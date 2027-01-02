"""NFR-03: CSRF on sign-in and registration, attempt limit in the Django admin (TIL-46)."""

import pytest
from django.contrib import admin
from django.test import Client
from django.urls import reverse
from rest_framework.test import APIClient

from apps.accounts.models import User
from tests.backend.conftest import PASSWORD

pytestmark = pytest.mark.django_db

REGISTRATION = {
    "username": "samat",
    "email": "samat@example.com",
    "password": PASSWORD,
    "accept_terms": True,
}


@pytest.fixture
def limits(settings):
    def _limits(**values):
        settings.RATE_LIMITS = {
            **settings.RATE_LIMITS,
            **{scope: (count, 900) for scope, count in values.items()},
        }

    return _limits


@pytest.fixture
def staff(make_user):
    return make_user(username="boss", role=User.Role.ADMIN, is_staff=True, is_superuser=True)


def api_sign_in(client, username="boss", password=PASSWORD):
    return client.post(
        reverse("auth-login"), {"username": username, "password": password}, format="json"
    )


def admin_sign_in(client, username="boss", password=PASSWORD, **headers):
    return client.post(
        reverse("admin:login"), {"username": username, "password": password}, **headers
    )


def is_signed_in(client):
    return "_auth_user_id" in client.session


def test_sign_in_needs_a_csrf_token(make_user, limits):
    make_user(username="aru")
    limits(login=1)
    client = APIClient(enforce_csrf_checks=True)

    for password in ("wrong-password", PASSWORD):
        response = api_sign_in(client, "aru", password)
        assert response.status_code == 403
        assert response.json()["code"] == "permission_denied"
    assert not is_signed_in(client)

    client.get(reverse("auth-csrf"))
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    # The refused requests above did not use up the limit of one attempt.
    assert api_sign_in(client, "aru").status_code == 200
    assert is_signed_in(client)


def test_registration_needs_a_csrf_token():
    client = APIClient(enforce_csrf_checks=True)

    assert client.post(reverse("auth-register"), REGISTRATION, format="json").status_code == 403
    assert not User.objects.exists()

    client.get(reverse("auth-csrf"))
    client.credentials(HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
    assert client.post(reverse("auth-register"), REGISTRATION, format="json").status_code == 201


def test_a_token_from_another_origin_is_refused(make_user, settings):
    settings.CSRF_TRUSTED_ORIGINS = ["https://tilqor.samatk.me"]
    make_user(username="aru")
    client = APIClient(enforce_csrf_checks=True)
    client.get(reverse("auth-csrf"))
    token = client.cookies["csrftoken"].value

    client.credentials(HTTP_X_CSRFTOKEN=token, HTTP_ORIGIN="https://evil.example")
    assert api_sign_in(client, "aru").status_code == 403
    client.credentials(HTTP_X_CSRFTOKEN=token, HTTP_ORIGIN="https://tilqor.samatk.me")
    assert api_sign_in(client, "aru").status_code == 200


def test_admin_models_stay_registered():
    assert admin.site.is_registered(User)


def test_failed_admin_sign_ins_are_limited_even_with_the_right_password(client, staff, limits):
    limits(login=2)

    assert admin_sign_in(client, password="wrong").status_code == 200
    assert admin_sign_in(client, username="BOSS", password="wrong").status_code == 200
    blocked = admin_sign_in(client)

    assert blocked.status_code == 429
    assert 0 < int(blocked["Retry-After"]) <= 900
    assert "Too many failed sign-in attempts. Try again in 15 min." in blocked.content.decode()
    assert not is_signed_in(client)
    assert admin_sign_in(client, REMOTE_ADDR="192.0.2.7").status_code == 302


def test_admin_limit_per_address_covers_different_usernames(client, limits):
    limits(login_ip=2)

    assert admin_sign_in(client, username="one").status_code == 200
    assert admin_sign_in(client, username="two").status_code == 200
    assert admin_sign_in(client, username="three").status_code == 429


def test_admin_and_api_share_the_counter(client, api_client, staff, limits):
    limits(login=2)

    assert api_sign_in(api_client, password="wrong").status_code == 400
    assert admin_sign_in(client, password="wrong").status_code == 200

    assert admin_sign_in(client).status_code == 429
    assert api_sign_in(api_client).status_code == 429


def test_successful_admin_sign_ins_do_not_use_up_the_limit(staff, limits):
    limits(login=1, login_ip=1)

    for _ in range(3):
        assert admin_sign_in(Client()).status_code == 302


def test_right_password_without_admin_access_counts_as_a_failed_attempt(client, make_user, limits):
    make_user(username="aru")
    limits(login=1)

    assert admin_sign_in(client, username="aru").status_code == 200
    assert admin_sign_in(client, username="aru").status_code == 429


def test_empty_admin_form_is_not_counted(client, staff, limits):
    limits(login=1)

    assert admin_sign_in(client, password="").status_code == 200
    assert admin_sign_in(client).status_code == 302


def test_admin_sign_in_page_opens_and_needs_a_csrf_token(staff):
    client = Client(enforce_csrf_checks=True)

    assert client.get(reverse("admin:login")).status_code == 200
    assert admin_sign_in(client).status_code == 403
