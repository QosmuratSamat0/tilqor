"""FR-01, NFR-03, NFR-04: password reset by email (TIL-39)."""

import logging
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from threading import Barrier
from urllib.parse import parse_qs, urlsplit

import pytest
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.db import close_old_connections, connection
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts import password_reset
from tests.backend.conftest import PASSWORD

pytestmark = pytest.mark.django_db

NEW_PASSWORD = "Zhana-Qupiya-2027"


@pytest.fixture(autouse=True)
def send_before_the_response(monkeypatch):
    monkeypatch.setattr(password_reset, "send_in_background", password_reset._send)


def request_link(client, email="aru@example.com"):
    return client.post(reverse("auth-password-reset"), {"email": email}, format="json")


def emailed_link(index=-1):
    lines = mail.outbox[index].body.splitlines()
    links = {line for line in lines if line.startswith("http")}
    assert len(links) == 1
    return links.pop()


def link_data(link):
    return {name: values[0] for name, values in parse_qs(urlsplit(link).fragment).items()}


def set_password(client, data, password=NEW_PASSWORD):
    return client.post(
        reverse("auth-password-reset-confirm"), {**data, "password": password}, format="json"
    )


def sign_in(client, password):
    return client.post(
        reverse("auth-login"), {"username": "aru", "password": password}, format="json"
    )


def assert_invalid_link(response):
    assert response.status_code == 400
    assert response.json()["code"] == "reset_link_invalid"


def test_user_sets_a_new_password_with_the_emailed_link(api_client, make_user, settings):
    settings.FRONTEND_URL = "https://front.example"
    make_user(username="aru")

    assert request_link(api_client, "ARU@example.com").status_code == 204

    assert len(mail.outbox) == 1
    message = mail.outbox[0]
    assert message.to == ["aru@example.com"]
    assert "құпиясөз" in message.body and "пароль" in message.body
    assert "Ваше имя пользователя: aru" in message.body
    link = emailed_link()
    assert link.startswith("https://front.example/reset-password#")
    # Nothing secret is in the part of the link that a browser sends to a server.
    assert urlsplit(link).query == ""

    assert set_password(api_client, link_data(link)).status_code == 204
    assert sign_in(api_client, PASSWORD).status_code == 400
    assert sign_in(api_client, NEW_PASSWORD).status_code == 200


def test_unknown_email_gets_the_same_answer(api_client, make_user):
    make_user(username="aru")

    known = request_link(api_client)
    unknown = request_link(api_client, "nobody@example.com")

    assert (known.status_code, known.content) == (unknown.status_code, unknown.content)
    assert len(mail.outbox) == 1


def test_mail_error_is_hidden_and_logged_without_private_data(
    api_client, make_user, monkeypatch, caplog
):
    make_user(username="aru")
    sent = []

    def fail(message):
        sent.append(message.body)
        raise OSError(f"refused: {message.to} {message.body}")

    monkeypatch.setattr("django.core.mail.EmailMessage.send", fail)
    with caplog.at_level(logging.DEBUG):
        response = request_link(api_client)

    assert response.status_code == 204
    assert len(sent) == 1
    assert "Password reset email was not sent: OSError" in caplog.text
    for private in ("aru@example.com", "reset-password#", "token="):
        assert private not in caplog.text


def test_link_and_password_are_not_logged(api_client, make_user, caplog):
    make_user(username="aru")
    with caplog.at_level(logging.DEBUG):
        request_link(api_client)
        data = link_data(emailed_link())
        set_password(api_client, data, "12345")
        set_password(api_client, data)
        set_password(api_client, data)

    for secret in (data["token"], NEW_PASSWORD):
        assert secret not in caplog.text


def test_link_works_once(api_client, make_user):
    make_user(username="aru")
    request_link(api_client)
    request_link(api_client)
    first, second = link_data(emailed_link(0)), link_data(emailed_link(1))

    assert set_password(api_client, first).status_code == 204
    assert_invalid_link(set_password(api_client, first, "Another-Pass-2028"))
    assert_invalid_link(set_password(api_client, second, "Another-Pass-2028"))
    assert sign_in(api_client, NEW_PASSWORD).status_code == 200


@pytest.mark.parametrize(("age", "works"), [(59, True), (61, False)])
def test_link_works_for_one_hour(api_client, make_user, monkeypatch, age, works):
    make_user(username="aru")
    request_link(api_client)
    monkeypatch.setattr(
        default_token_generator, "_now", lambda: datetime.now() + timedelta(minutes=age)
    )

    response = set_password(api_client, link_data(emailed_link()))

    if works:
        assert response.status_code == 204
    else:
        assert_invalid_link(response)


@pytest.mark.parametrize(
    "change",
    [
        {"token": "abc-def"},
        {"uid": "!!!"},
        {"uid": "_w"},
        {"uid": "OTk5OTk5OTk5OTk5OTk5OTk5OTk5OTk5"},
        {"uid": "other"},
    ],
)
def test_changed_link_is_rejected(api_client, make_user, change):
    user = make_user(username="aru")
    other = make_user(username="dana")
    request_link(api_client)
    if change == {"uid": "other"}:
        change = {"uid": password_reset.urlsafe_base64_encode(str(other.pk).encode())}

    assert_invalid_link(set_password(api_client, {**link_data(emailed_link()), **change}))
    for account in (user, other):
        account.refresh_from_db()
        assert account.check_password(PASSWORD)


def test_reset_signs_out_other_devices(api_client, make_user):
    make_user(username="aru")
    phone = APIClient()
    sign_in(phone, PASSWORD)
    # The sign-in changes the account, so the link is requested after it.
    request_link(api_client)
    assert phone.get(reverse("auth-me")).status_code == 200

    set_password(api_client, link_data(emailed_link()))

    assert phone.get(reverse("auth-me")).status_code == 403


@pytest.mark.parametrize(
    ("password", "code"),
    [
        ("Ab1-x", "password_too_short"),
        ("password", "password_too_common"),
        ("8301746529", "password_entirely_numeric"),
        ("aru@example.com", "password_too_similar"),
    ],
)
def test_password_rules_are_the_same_as_at_registration(api_client, make_user, password, code):
    make_user(username="aru")
    request_link(api_client)
    data = link_data(emailed_link())

    response = set_password(api_client, data, password)

    assert response.status_code == 400
    assert response.json()["password"]
    assert code in response.json()["codes"]["password"]
    # The link still works after a refused password.
    assert set_password(api_client, data).status_code == 204


def test_seed_inactive_and_passwordless_accounts_get_no_email(api_client, make_user):
    make_user(username="seed")
    make_user(username="seed_2")
    make_user(username="blocked", is_active=False)
    external = make_user(username="external")
    external.set_unusable_password()
    external.save()

    for name in ("seed", "seed_2", "blocked", "external"):
        assert request_link(api_client, f"{name}@example.com").status_code == 204
    assert mail.outbox == []


def test_account_blocked_after_the_request_cannot_use_the_link(api_client, make_user):
    user = make_user(username="aru")
    request_link(api_client)
    user.is_active = False
    user.save()

    assert_invalid_link(set_password(api_client, link_data(emailed_link())))


@pytest.mark.parametrize("username", ["Prize: https://evil.example", "www.evil.example"])
def test_username_with_a_link_is_not_put_into_the_email(api_client, make_user, username):
    user = make_user(username="aru")
    user.username = username
    user.save()

    request_link(api_client)

    assert "evil.example" not in mail.outbox[0].body


@pytest.mark.parametrize("emails", [["aru@example.com", "ARU@example.com"], ["x@a.kz", "x@a.kz"]])
def test_requests_are_limited_per_email(api_client, make_user, settings, emails):
    settings.RATE_LIMITS = {**settings.RATE_LIMITS, "password_reset": (1, 900)}
    make_user(username="aru")

    assert request_link(api_client, emails[0]).status_code == 204
    # Another address of the client does not help.
    api_client.defaults["REMOTE_ADDR"] = "203.0.113.9"
    response = request_link(api_client, emails[1])

    assert response.status_code == 429
    assert response.json()["code"] == "throttled"
    assert request_link(api_client, "other@example.com").status_code == 204


def test_similar_letters_do_not_bypass_the_email_limit(api_client, make_user, settings):
    settings.RATE_LIMITS = {**settings.RATE_LIMITS, "password_reset": (1, 900)}
    make_user(username="aigerim")

    codes = [
        request_link(api_client, f"{name}@example.com").status_code
        for name in ("aigerim", "a\u0131gerim", "aiger\u0131m")
    ]

    assert codes == [204, 429, 429]
    assert len(mail.outbox) == 1


def test_requests_are_limited_per_ip_address(api_client, settings):
    settings.RATE_LIMITS = {**settings.RATE_LIMITS, "password_reset_ip": (2, 900)}

    codes = [request_link(api_client, f"u{n}@example.com").status_code for n in range(3)]

    assert codes == [204, 204, 429]


def test_failed_sign_ins_do_not_block_the_new_password(api_client, make_user, settings):
    settings.RATE_LIMITS = {**settings.RATE_LIMITS, "login": (2, 900)}
    make_user(username="aru")
    for _ in range(2):
        sign_in(api_client, "forgotten")
    assert sign_in(api_client, PASSWORD).status_code == 429
    request_link(api_client)

    set_password(api_client, link_data(emailed_link()))

    assert sign_in(api_client, NEW_PASSWORD).status_code == 200


def test_requests_without_a_csrf_token_are_rejected(make_user):
    make_user(username="aru")
    client = APIClient(enforce_csrf_checks=True)

    assert request_link(client).status_code == 403
    assert set_password(client, {"uid": "MQ", "token": "a-b"}).status_code == 403
    assert mail.outbox == []

    client.get(reverse("auth-csrf"))
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    assert request_link(client).status_code == 204
    assert set_password(client, link_data(emailed_link())).status_code == 204


@pytest.mark.parametrize("email", ["", "not-an-email"])
def test_wrong_email_format_is_rejected(api_client, email):
    response = request_link(api_client, email)

    assert response.status_code == 400
    assert "email" in response.json()


def test_email_is_sent_after_the_response(api_client, make_user, monkeypatch):
    make_user(username="aru")
    started = []
    monkeypatch.undo()
    monkeypatch.setattr(password_reset.Thread, "start", lambda thread: started.append(thread))

    assert request_link(api_client).status_code == 204

    assert mail.outbox == []
    assert len(started) == 1
    started[0].run()
    assert len(mail.outbox) == 1


@pytest.mark.django_db(transaction=True)
def test_parallel_requests_use_the_link_once(api_client, make_user):
    make_user(username="aru")
    request_link(api_client)
    data = link_data(emailed_link())
    barrier = Barrier(4)

    def attempt(number):
        close_old_connections()
        try:
            barrier.wait(timeout=10)
            return set_password(APIClient(), data, f"{NEW_PASSWORD}-{number}").status_code
        finally:
            connection.close()

    with ThreadPoolExecutor(4) as pool:
        codes = list(pool.map(attempt, range(4)))

    assert sorted(codes) == [204, 400, 400, 400]
