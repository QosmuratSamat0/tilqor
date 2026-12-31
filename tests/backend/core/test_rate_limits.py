"""NFR-03, risk R-05: request limits for sign-in, registration and submissions (TIL-42)."""

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from django.db import close_old_connections, connection
from django.test import RequestFactory
from django.urls import reverse
from django.utils import timezone
from rest_framework.exceptions import Throttled

from apps.accounts.models import User
from apps.contributions.models import Contribution, ContributionVersion, SourceSentence, Task
from apps.core.models import RateLimitCounter
from apps.core.rate_limits import client_ip, consume
from apps.verification.models import Review
from common.choices import Domain
from config.settings import env_rate
from tests.backend.conftest import PASSWORD


@pytest.fixture
def limits(settings):
    def _limits(**values):
        settings.RATE_LIMITS = {
            **settings.RATE_LIMITS,
            **{scope: (count, 900) for scope, count in values.items()},
        }

    return _limits


def sign_in(client, username="aru", password="wrong-password", **headers):
    return client.post(
        reverse("auth-login"),
        {"username": username, "password": password},
        format="json",
        **headers,
    )


def register(client, number, **overrides):
    data = {
        "username": f"user{number}",
        "email": f"user{number}@example.com",
        "password": PASSWORD,
        "accept_terms": True,
        **overrides,
    }
    return client.post(reverse("auth-register"), data, format="json")


def make_task(text="Пример"):
    sentence = SourceSentence.objects.create(text_ru=text, domain=Domain.IT, is_original=True)
    return Task.objects.create(
        type=Task.Type.TRANSLATION, domain=Domain.IT, source_sentence=sentence
    )


def assert_throttled(response):
    assert response.status_code == 429
    body = response.json()
    assert body["code"] == "throttled"
    wait = int(response["Retry-After"])
    assert 0 < wait <= 900
    assert body["params"]["detail"] == {"retry_after": wait, "minutes": -(-wait // 60)}


@pytest.mark.django_db
def test_failed_sign_ins_are_limited_even_with_the_right_password(api_client, make_user, limits):
    make_user(username="aru")
    limits(login=2)

    assert sign_in(api_client).status_code == 400
    assert sign_in(api_client, username="ARU").status_code == 400
    assert_throttled(sign_in(api_client, password=PASSWORD))
    assert api_client.get(reverse("auth-me")).status_code == 403


@pytest.mark.django_db
def test_successful_sign_ins_do_not_use_up_the_limit(api_client, make_user, limits):
    make_user(username="aru")
    limits(login=2, login_ip=2)

    for _ in range(5):
        assert sign_in(api_client, password=PASSWORD).status_code == 200
    assert sign_in(api_client).status_code == 400
    assert sign_in(api_client, password=PASSWORD).status_code == 200


@pytest.mark.django_db
def test_blocked_answer_is_the_same_for_existing_and_unknown_usernames(
    api_client, make_user, limits
):
    make_user(username="aru")
    limits(login=1)
    answers = []
    for username in ("aru", "nobody"):
        assert sign_in(api_client, username=username).status_code == 400
        blocked = sign_in(api_client, username=username)
        assert_throttled(blocked)
        answers.append((blocked.status_code, set(blocked.json()), blocked.json()["code"]))

    assert answers[0] == answers[1]


@pytest.mark.django_db
def test_sign_in_limit_per_address_covers_different_usernames(api_client, limits):
    limits(login_ip=2)

    assert sign_in(api_client, username="one").status_code == 400
    assert sign_in(api_client, username="two").status_code == 400
    assert_throttled(sign_in(api_client, username="three"))
    assert sign_in(api_client, username="three", REMOTE_ADDR="192.0.2.7").status_code == 400


@pytest.mark.django_db
def test_forged_forwarded_header_does_not_bypass_the_limit(api_client, limits, settings):
    limits(login=1)

    # Without a trusted proxy the header is ignored.
    assert sign_in(api_client, HTTP_X_FORWARDED_FOR="1.1.1.1").status_code == 400
    assert_throttled(sign_in(api_client, HTTP_X_FORWARDED_FOR="2.2.2.2"))

    # Behind Caddy only the value that Caddy wrote counts.
    settings.TRUST_PROXY_HEADERS = True
    first = sign_in(api_client, HTTP_X_FORWARDED_FOR="1.1.1.1, 198.51.100.4")
    assert first.status_code == 400
    assert_throttled(sign_in(api_client, HTTP_X_FORWARDED_FOR="2.2.2.2, 198.51.100.4"))
    assert sign_in(api_client, HTTP_X_FORWARDED_FOR="198.51.100.5").status_code == 400


@pytest.mark.parametrize(
    ("address", "expected"),
    [
        ("192.0.2.1", "192.0.2.1"),
        ("2001:db8:1:2:3::4", "2001:db8:1:2::/64"),
        ("::1", "::/64"),
        ("::ffff:192.0.2.1", "192.0.2.1"),
        ("not-an-address", "unknown"),
    ],
)
def test_client_ip(address, expected):
    assert client_ip(RequestFactory().get("/", REMOTE_ADDR=address)) == expected


@pytest.mark.django_db
def test_registration_limit_counts_valid_data_and_saves_nothing_over_it(api_client, limits):
    limits(register=1)

    assert register(api_client, 1, password="123").status_code == 400
    assert register(api_client, 1).status_code == 201
    api_client.logout()
    assert_throttled(register(api_client, 2))
    assert not User.objects.filter(username="user2").exists()


@pytest.mark.django_db
def test_submission_limit_is_shared_by_translations_and_versions(api_client, make_user, limits):
    limits(submission=2)
    first, second, third = make_task("Один"), make_task("Два"), make_task("Три")
    author = make_user(username="author")
    api_client.force_authenticate(author)

    def submit(task):
        return api_client.post(f"/api/tasks/{task.pk}/contributions/", {"text_kk": "Қазақша мәтін"})

    assert submit(first).status_code == 201
    assert submit(second).status_code == 201
    ContributionVersion.objects.filter(contribution__task=first).update(status="needs_edit")
    contribution = Contribution.objects.get(task=first)
    assert_throttled(submit(third))
    assert_throttled(
        api_client.post(
            f"/api/contributions/{contribution.pk}/versions/", {"text_kk": "Жаңа қазақша мәтін"}
        )
    )
    assert ContributionVersion.objects.count() == 2

    api_client.force_authenticate(make_user(username="other"))
    assert submit(third).status_code == 201


@pytest.mark.django_db
def test_review_limit_saves_nothing_over_it(api_client, make_user, limits):
    limits(review=1)
    author = make_user(username="author")
    versions = [
        ContributionVersion.objects.create(
            contribution=Contribution.objects.create(task=make_task(text), author=author),
            number=1,
            text_kk="Қазақша мәтін",
        )
        for text in ("Один", "Два")
    ]
    api_client.force_authenticate(make_user(username="reviewer", role=User.Role.REVIEWER))

    def vote(version):
        return api_client.post("/api/reviews/", {"version_id": version.pk, "decision": "accept"})

    assert vote(versions[0]).status_code == 201
    assert_throttled(vote(versions[1]))
    assert Review.objects.count() == 1


@pytest.mark.django_db
def test_new_window_starts_after_the_old_one_and_expired_rows_are_deleted(limits):
    limits(login=1)
    consume(("login", "a"))
    consume(("login", "b"))
    with pytest.raises(Throttled):
        consume(("login", "a"))

    RateLimitCounter.objects.update(expires_at=timezone.now() - timedelta(seconds=1))
    consume(("login", "a"))

    assert RateLimitCounter.objects.get().count == 1


@pytest.mark.django_db
def test_blocked_request_does_not_count_in_the_other_limit(limits):
    limits(login=1, login_ip=2)
    consume(("login", "a"), ("login_ip", "ip"))
    with pytest.raises(Throttled):
        consume(("login", "a"), ("login_ip", "ip"))

    consume(("login", "b"), ("login_ip", "ip"))


@pytest.mark.django_db(transaction=True)
def test_parallel_requests_cannot_exceed_the_limit(limits):
    if connection.vendor != "postgresql":
        pytest.skip("Row locks need PostgreSQL.")
    limits(login=3, login_ip=100)
    barrier = Barrier(8)

    def attempt(_):
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            consume(("login", "a"), ("login_ip", "ip"))
            return True
        except Throttled:
            return False
        finally:
            connection.close()

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(attempt, range(8)))

    assert results.count(True) == 3


def test_env_rate(monkeypatch):
    monkeypatch.delenv("TILQOR_TEST_RATE", raising=False)
    assert env_rate("TILQOR_TEST_RATE", "10/15m") == (10, 900)
    monkeypatch.setenv("TILQOR_TEST_RATE", "500/1h")
    assert env_rate("TILQOR_TEST_RATE", "10/15m") == (500, 3600)
    for wrong in ("10", "0/1h", "10/day"):
        monkeypatch.setenv("TILQOR_TEST_RATE", wrong)
        with pytest.raises(RuntimeError, match="TILQOR_TEST_RATE"):
            env_rate("TILQOR_TEST_RATE", "10/15m")
