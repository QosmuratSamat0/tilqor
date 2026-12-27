"""Daily test API: one shared test per day, one scored attempt per participant."""

from datetime import timedelta

import pytest
from django.contrib.auth.hashers import make_password
from django.utils import timezone

from apps.accounts.models import User
from apps.contributions.models import Contribution, ContributionVersion, Task, VariantPreference
from apps.glossary.models import Term
from apps.practice.models import DailyTest, TestAttempt
from apps.practice.selectors import practice_terms

pytestmark = pytest.mark.django_db
TODAY_URL = "/api/practice/today/"
Status = ContributionVersion.Status


@pytest.fixture
def seed_user(make_user):
    user = make_user(username="seed")
    user.set_unusable_password()
    user.save()
    return user


@pytest.fixture
def add_variant():
    def create(author, number=1, text_kk=None, status=Status.SUBMITTED, **term_fields):
        term, _ = Term.objects.get_or_create(
            text_ru=f"термин {number}", domain="it", defaults=term_fields
        )
        task, _ = Task.objects.get_or_create(type=Task.Type.TERM, term=term, domain="it")
        contribution = Contribution.objects.create(task=task, author=author)
        return ContributionVersion.objects.create(
            contribution=contribution,
            number=1,
            text_kk=text_kk or f"нұсқа {number}",
            status=status,
        )

    return create


@pytest.fixture
def seeded_terms(seed_user, add_variant):
    return [add_variant(seed_user, number) for number in range(1, 13)]


@pytest.fixture
def client(api_client, make_user):
    api_client.force_authenticate(make_user())
    return api_client


def _correct_answers():
    return [question["correct"] for question in DailyTest.objects.get().questions]


def test_requires_login(api_client):
    assert api_client.get(TODAY_URL).status_code == 403
    assert api_client.post("/api/practice/1/attempt/", {"answers": []}).status_code == 403


def test_empty_test_is_not_stored(client):
    body = client.get(TODAY_URL).json()
    assert body["id"] is None
    assert body["questions"] == []
    assert not DailyTest.objects.exists()


def test_test_is_shared_stable_and_hides_answers(client, seeded_terms, make_user):
    first = client.get(TODAY_URL).json()
    assert len(first["questions"]) == 10
    assert first["result"] is None
    assert set(first["questions"][0]) == {"kind", "domain", "prompt", "hint", "options"}

    ContributionVersion.objects.filter(pk=seeded_terms[0].pk).update(status=Status.REJECTED)
    client.force_authenticate(make_user(username="second"))
    assert client.get(TODAY_URL).json() == first


def test_attempt_is_scored_once_and_returned_afterwards(client, seeded_terms):
    test_id = client.get(TODAY_URL).json()["id"]
    answers = _correct_answers()
    answers[0] = None
    answers[1] = (answers[1] + 1) % 4
    url = f"/api/practice/{test_id}/attempt/"

    response = client.post(url, {"answers": answers}, format="json")
    assert response.status_code == 201
    result = response.json()
    assert (result["score"], result["total"]) == (8, 10)
    assert [item["is_correct"] for item in result["answers"]] == [False, False] + [True] * 8
    assert result["answers"][0]["is_verified"] is False
    assert client.get(TODAY_URL).json()["result"] == result

    repeated = client.post(url, {"answers": _correct_answers()}, format="json")
    assert repeated.status_code == 409
    assert repeated.json()["code"] == "test_already_completed"
    assert TestAttempt.objects.get().score == 8


@pytest.mark.parametrize("answers", [[0], [4] * 10, ["x"] * 10, None])
def test_invalid_answers_are_rejected(client, seeded_terms, answers):
    test_id = client.get(TODAY_URL).json()["id"]
    response = client.post(
        f"/api/practice/{test_id}/attempt/", {"answers": answers}, format="json"
    )
    assert response.status_code == 400
    assert "answers" in response.json()
    assert not TestAttempt.objects.exists()


def test_unknown_and_old_tests_are_refused_but_yesterday_is_accepted(client, seeded_terms):
    client.get(TODAY_URL)
    test = DailyTest.objects.get()
    payload = {"answers": _correct_answers()}
    url = f"/api/practice/{test.pk}/attempt/"
    assert client.post("/api/practice/999999/attempt/", payload, format="json").status_code == 404

    test.date = timezone.localdate() - timedelta(days=2)
    test.save()
    closed = client.post(url, payload, format="json")
    assert (closed.status_code, closed.json()["code"]) == (409, "test_closed")

    test.date = timezone.localdate() - timedelta(days=1)
    test.save()
    assert client.post(url, payload, format="json").status_code == 201


def test_accepted_variant_replaces_team_variant(seed_user, add_variant, make_user):
    add_variant(seed_user, 1, "команда нұсқасы")
    add_variant(make_user(username="other"), 1, "қабылданған", status=Status.ACCEPTED)
    [term] = practice_terms()
    assert (term.answer_kk, term.is_verified) == ("қабылданған", True)
    assert term.variants_kk == {"команда нұсқасы", "қабылданған"}


def test_unreviewed_variants_of_ordinary_users_are_not_used(add_variant, make_user):
    add_variant(make_user(username="other"), 1)
    # Registering a seed-like name must not make a participant's variants trusted.
    add_variant(make_user(username="seed_9"), 2)
    assert practice_terms() == []


def test_rejected_and_unlicensed_team_variants_are_not_used(seed_user, add_variant):
    add_variant(seed_user, 1, status=Status.REJECTED)
    add_variant(seed_user, 2, source="External", licence="")
    assert practice_terms() == []


def test_team_variant_equal_to_russian_term_gives_way_to_another(seed_user, add_variant):
    second = User.objects.create(
        username="seed_2", email="s2@example.com", password=make_password(None)
    )
    add_variant(seed_user, 1, "термин 1")
    add_variant(second, 1, "атау")
    [term] = practice_terms()
    assert term.answer_kk == "атау"


def test_term_task_question_has_four_options_and_checks_the_answer(client, seeded_terms):
    version = seeded_terms[0]
    url = f"/api/practice/tasks/{version.contribution.task_id}/"

    question = client.get(url).json()
    assert client.get(url).json() == question
    assert set(question) == {"kind", "domain", "prompt", "hint", "options"}
    assert question["prompt"] == "термин 1"
    assert len(set(question["options"])) == 4
    assert version.text_kk in question["options"]

    wrong = next(option for option in question["options"] if option != version.text_kk)
    for answer, expected in [(version.text_kk, True), (wrong, False), (None, False)]:
        response = client.post(url, {"answer": answer}, format="json")
        assert response.status_code == 200
        assert response.json() == {
            "is_correct": expected,
            "correct_text": version.text_kk,
            "is_verified": False,
        }
    assert client.post(url, {}, format="json").status_code == 400
    # Practising is not voting: wrong options must never reach the collected data.
    assert not VariantPreference.objects.exists()


def test_term_task_without_enough_terms_has_no_question(client, seed_user, add_variant):
    version = add_variant(seed_user, 1)
    for task_id in (version.contribution.task_id, 999999):
        assert client.get(f"/api/practice/tasks/{task_id}/").status_code == 404
