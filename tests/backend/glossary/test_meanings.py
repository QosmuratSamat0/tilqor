"""TIL-37: a Russian word with several meanings has one labelled entry per meaning."""

import csv
import io
import shutil

import pytest
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, connection, transaction
from django.db.migrations.executor import MigrationExecutor
from django.test import RequestFactory

from apps.accounts.models import User
from apps.contributions.models import ContributionVersion, Task, VariantPreference
from apps.glossary.domain.seed import SeedFormatError, parse_terms_csv
from apps.glossary.errors import GlossaryError
from apps.glossary.models import Term
from apps.glossary.services import recommend_term_variant
from common.choices import Domain

HEADER = "text_ru,meaning,definition,domain,variants_kk,source,licence\n"
ONION_ROW = "лук,овощ,Овощ с резким запахом.,everyday,пияз,,\n"
BOW_ROW = "лук,оружие,Оружие для стрельбы стрелами.,everyday,садақ,,\n"


def make_seed_dir(fixtures_dir, target, terms):
    for filename in ("sentences.csv", "connectors.csv"):
        shutil.copy(fixtures_dir / filename, target / filename)
    (target / "terms.csv").write_text(terms, encoding="utf-8")
    return target


def term_form(data, instance=None):
    request = RequestFactory().post("/")
    request.user = User(role=User.Role.MODERATOR, is_staff=True, is_superuser=True)
    form_class = admin.site._registry[Term].get_form(request, instance, change=instance is not None)
    return form_class(data={"domain": "everyday", **data}, instance=instance)


@pytest.fixture
def onion_and_bow(make_term_with_task, make_version_on_task):
    entries = {}
    for meaning, text_kk in (("овощ", "пияз"), ("оружие", "садақ")):
        term, task = make_term_with_task(text_ru="лук", domain=Domain.EVERYDAY, source="")
        term.meaning = meaning
        term.save(update_fields=["meaning"])
        entries[meaning] = (term, task, make_version_on_task(task, text_kk=text_kk))
    return entries


@pytest.mark.django_db
def test_same_word_can_have_two_meanings_but_not_the_same_entry_twice():
    for meaning in ("овощ", "оружие"):
        Term.objects.create(text_ru="лук", domain=Domain.EVERYDAY, meaning=meaning)

    assert [str(term) for term in Term.objects.all()] == ["лук · овощ", "лук · оружие"]
    with pytest.raises(IntegrityError), transaction.atomic():
        Term.objects.create(text_ru="лук", domain=Domain.EVERYDAY, meaning="овощ")

    form = term_form({"text_ru": "лук", "meaning": "  овощ "})
    assert not form.is_valid()
    assert "already exists" in str(form.errors)


@pytest.mark.django_db
def test_admin_requires_a_label_on_every_entry_of_a_word():
    first = Term.objects.create(text_ru="лук", domain=Domain.EVERYDAY)

    # Another domain counts too, and the entry that already exists needs its label first.
    for meaning in ("", "оружие"):
        form = term_form({"text_ru": "лук", "domain": "engineering", "meaning": meaning})
        assert not form.is_valid()
        assert "needs a meaning label" in str(form.errors["meaning"])

    form = term_form({"text_ru": "лук", "meaning": "овощ"}, instance=first)
    assert form.is_valid(), form.errors
    form.save()
    form = term_form({"text_ru": "лук", "meaning": "оружие"})
    assert form.is_valid(), form.errors
    form.save()

    form = term_form({"text_ru": "лук", "meaning": ""}, instance=first)
    assert not form.is_valid()
    assert "needs a meaning label" in str(form.errors["meaning"])


@pytest.mark.django_db
def test_old_unlabelled_entries_can_be_labelled_one_after_another():
    terms = [
        Term.objects.create(text_ru="ключ", domain=domain)
        for domain in (Domain.IT, Domain.EVERYDAY)
    ]
    for term, meaning in zip(terms, ("шифр", "от замка"), strict=True):
        term.meaning = meaning
        term.full_clean()
        term.save()

    renamed = Term.objects.create(text_ru="замок", domain=Domain.IT, meaning="дверной")
    Term.objects.create(text_ru="коса", domain=Domain.IT)
    renamed.text_ru = "коса"
    with pytest.raises(ValidationError, match="existing entry first"):
        renamed.full_clean()


@pytest.mark.django_db
@pytest.mark.parametrize("meaning", ["а" * 41, "одно два три четыре"])
def test_admin_refuses_a_long_label(meaning):
    assert "meaning" in term_form({"text_ru": "лук", "meaning": meaning}).errors


@pytest.mark.django_db
def test_seed_loads_two_meanings_once(seed_fixtures_dir, tmp_path):
    seed_dir = make_seed_dir(seed_fixtures_dir, tmp_path, HEADER + ONION_ROW + BOW_ROW)

    for _ in range(2):
        call_command("load_seed", "--dir", str(seed_dir))
        assert {
            (v.contribution.task.term.meaning, v.text_kk)
            for v in ContributionVersion.objects.all()
        } == {("овощ", "пияз"), ("оружие", "садақ")}
        assert Term.objects.count() == 2
        assert Task.objects.filter(type=Task.Type.TERM).count() == 2


@pytest.mark.parametrize(
    ("rows", "line", "message"),
    [
        (ONION_ROW + BOW_ROW.replace("оружие,", ",", 1), 3, "needs a meaning label"),
        (
            ONION_ROW + BOW_ROW.replace("оружие,", ",", 1).replace("everyday", "it"),
            3,
            "needs a meaning label",
        ),
        (ONION_ROW + ONION_ROW, 3, "Duplicate term"),
        (ONION_ROW.replace("овощ", "а" * 41), 2, "exceeds 40"),
        (ONION_ROW.replace("овощ", "одно два три четыре"), 2, "at most 3 words"),
    ],
)
def test_seed_file_with_a_bad_label_is_rejected(tmp_path, rows, line, message):
    (tmp_path / "terms.csv").write_text(HEADER + rows, encoding="utf-8")
    with pytest.raises(SeedFormatError, match=message) as exc_info:
        parse_terms_csv(tmp_path)
    assert exc_info.value.line_number == line


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("stored", "row"), [("", ONION_ROW), ("оружие", ONION_ROW.replace("овощ,", ",", 1))]
)
def test_seed_checks_labels_against_stored_terms(seed_fixtures_dir, tmp_path, stored, row):
    Term.objects.create(text_ru="лук", domain=Domain.EVERYDAY, meaning=stored)
    seed_dir = make_seed_dir(seed_fixtures_dir, tmp_path, HEADER + row)

    with pytest.raises(CommandError, match="line 2.*needs a meaning label"):
        call_command("load_seed", "--dir", str(seed_dir))
    assert Term.objects.count() == 1


@pytest.mark.django_db
def test_dictionary_and_catalogue_keep_meanings_apart(api_client, onion_and_bow):
    for query, meaning in (("пияз", "овощ"), ("садақ", "оружие")):
        results = api_client.get("/api/dictionary/", {"q": query}).data["results"]
        assert [(item["text_ru"], item["meaning"]) for item in results] == [("лук", meaning)]
        detail = api_client.get(f"/api/dictionary/{onion_and_bow[meaning][0].pk}/").data
        assert detail["meaning"] == meaning
        assert [variant["text_kk"] for variant in detail["alternatives"]] == [query]

    catalogue = api_client.get("/api/catalogue/today/").data
    assert {item["meaning"] for item in catalogue["top_words"]} == {"овощ", "оружие"}
    word = catalogue["word_of_the_day"]
    assert onion_and_bow[word["meaning"]][0].pk == word["term_id"]


@pytest.mark.django_db
def test_tasks_and_own_contributions_return_the_meaning(
    api_client, onion_and_bow, make_sentence_with_task
):
    term, task, version = onion_and_bow["овощ"]
    _, sentence_task = make_sentence_with_task()
    api_client.force_authenticate(version.contribution.author)

    tasks = {item["id"]: item["meaning"] for item in api_client.get("/api/tasks/").data["results"]}
    assert (tasks[task.pk], tasks[sentence_task.pk]) == ("овощ", "")
    detail = api_client.get(f"/api/tasks/{task.pk}/").data
    assert detail["meaning"] == "овощ"
    assert [variant["text_kk"] for variant in detail["variants"]] == ["пияз"]
    own = api_client.get("/api/contributions/me/").data
    assert [item["meaning"] for item in own] == ["овощ"]


@pytest.mark.django_db
def test_votes_and_recommendations_stay_separate(api_client, onion_and_bow, user_factory):
    voter = user_factory()
    moderator = user_factory(role=User.Role.MODERATOR)
    api_client.force_authenticate(voter)
    for _, task, version in onion_and_bow.values():
        url = f"/api/tasks/{task.pk}/preference/"
        assert api_client.put(url, {"version_id": version.pk}).status_code in (200, 201)
    assert VariantPreference.objects.filter(user=voter).count() == 2

    onion, bow = onion_and_bow["овощ"], onion_and_bow["оружие"]
    args = {"moderator": moderator, "term_id": onion[0].pk, "reason": "Общепринятый вариант"}
    with pytest.raises(GlossaryError):
        recommend_term_variant(version_id=bow[2].pk, **args)
    recommend_term_variant(version_id=onion[2].pk, **args)
    assert Term.objects.get(pk=onion[0].pk).recommended_version_id == onion[2].pk
    assert Term.objects.get(pk=bow[0].pk).recommended_version_id is None


@pytest.mark.django_db
def test_exports_contain_the_same_meanings(
    api_client, onion_and_bow, make_term_with_task, make_sentence_with_task, make_version_on_task
):
    single = make_version_on_task(make_term_with_task()[1])
    sentence = make_version_on_task(make_sentence_with_task()[1])
    expected = {entry[2].pk: meaning for meaning, entry in onion_and_bow.items()}
    expected |= {single.pk: "", sentence.pk: ""}

    records = api_client.get("/api/exports/dataset.json").json()["records"]
    assert {row["id"]: row["meaning"] for row in records} == expected
    text = api_client.get("/api/exports/dataset.csv").content.decode("utf-8-sig")
    rows = csv.DictReader(io.StringIO(text))
    assert {int(row["id"]): row["meaning"] for row in rows} == expected


@pytest.mark.django_db(transaction=True)
def test_migration_keeps_terms_votes_and_recommendations(django_user_model):
    old = ("glossary", "0003_term_licence_term_source_url")
    contributions = ("contributions", "0003_contributionversion_licence_and_more")
    executor = MigrationExecutor(connection)
    leaves = executor.loader.graph.leaf_nodes()
    user = django_user_model.objects.create_user(
        username="voter", email="voter@example.com", password="Kazakh-Tilqor-2026"
    )
    try:
        executor.migrate([old])
        apps = executor.loader.project_state([old, contributions]).apps
        term = apps.get_model("glossary", "Term").objects.create(text_ru="лук", domain="everyday")
        task = apps.get_model("contributions", "Task").objects.create(
            type="term", domain="everyday", term=term
        )
        contribution = apps.get_model("contributions", "Contribution").objects.create(
            task=task, author_id=user.pk
        )
        version = apps.get_model("contributions", "ContributionVersion").objects.create(
            contribution=contribution, number=1, text_kk="пияз"
        )
        apps.get_model("contributions", "VariantPreference").objects.create(
            task=task, user_id=user.pk, version=version
        )
        term.recommended_version = version
        term.save()
    finally:
        MigrationExecutor(connection).migrate(leaves)

    migrated = Term.objects.get()
    assert (migrated.pk, migrated.text_ru, migrated.meaning) == (term.pk, "лук", "")
    assert migrated.recommended_version_id == version.pk
    assert ContributionVersion.objects.get().variantpreference_set.count() == 1
