import json
import os
import subprocess
import sys

import pytest

from config.settings import BASE_DIR, REPO_DIR, env_bool, env_list

RATE_LIMIT_VARIABLES = {
    "login": "RATE_LIMIT_LOGIN",
    "login_ip": "RATE_LIMIT_LOGIN_IP",
    "register": "RATE_LIMIT_REGISTER",
    "password_reset": "RATE_LIMIT_PASSWORD_RESET",
    "password_reset_ip": "RATE_LIMIT_PASSWORD_RESET_IP",
    "submission": "RATE_LIMIT_SUBMISSION",
    "review": "RATE_LIMIT_REVIEW",
}


def load_rate_limits(**variables):
    """Load the settings in a new process, so a developer's own .env does not matter."""
    # An empty value means "use the default" and still wins over the .env file.
    values = {name: "" for name in RATE_LIMIT_VARIABLES.values()} | variables
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "import json; from config.settings import RATE_LIMITS; print(json.dumps(RATE_LIMITS))",
        ],
        cwd=BASE_DIR,
        env={**os.environ, "DJANGO_SECRET_KEY": "test-only", **values},
        capture_output=True,
        text=True,
        check=True,
    )
    return {scope: tuple(limit) for scope, limit in json.loads(result.stdout).items()}


def test_default_rate_limits():
    assert load_rate_limits() == {
        "login": (10, 900),
        "login_ip": (100, 3600),
        "register": (20, 3600),
        "password_reset": (5, 3600),
        "password_reset_ip": (20, 3600),
        "submission": (60, 3600),
        "review": (120, 3600),
    }


@pytest.mark.parametrize("path", ["config.example.env", "deploy/prod.example.env"])
def test_example_files_contain_the_default_rate_limits(path):
    lines = (REPO_DIR / path).read_text(encoding="utf-8-sig").splitlines()
    values = dict(line.split("=", 1) for line in lines if line.startswith("RATE_LIMIT_"))

    assert set(values) == set(RATE_LIMIT_VARIABLES.values())
    assert load_rate_limits(**values) == load_rate_limits()


def test_every_rate_limit_has_its_own_variable():
    values = {name: f"{n}/1m" for n, name in enumerate(RATE_LIMIT_VARIABLES.values(), start=1)}

    assert load_rate_limits(**values) == {
        scope: (n, 60) for n, scope in enumerate(RATE_LIMIT_VARIABLES, start=1)
    }


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("true", True), ("1", True), ("Yes", True), ("false", False), ("0", False), ("", False)],
)
def test_env_bool_parses_common_values(monkeypatch, raw, expected):
    monkeypatch.setenv("TILQOR_TEST_FLAG", raw)

    assert env_bool("TILQOR_TEST_FLAG") is expected


def test_env_bool_uses_default_when_unset(monkeypatch):
    monkeypatch.delenv("TILQOR_TEST_FLAG", raising=False)

    assert env_bool("TILQOR_TEST_FLAG", default=True) is True


def test_env_list_splits_and_strips(monkeypatch):
    monkeypatch.setenv("TILQOR_TEST_HOSTS", " localhost, 127.0.0.1 ,,")

    assert env_list("TILQOR_TEST_HOSTS") == ["localhost", "127.0.0.1"]


def load_email_settings(**variables):
    names = ("EMAIL_HOST", "EMAIL_PORT", "FRONTEND_URL", "DEFAULT_FROM_EMAIL")
    code = (
        "import json; from config import settings as s; print(json.dumps("
        "[getattr(s, 'EMAIL_BACKEND', 'smtp'), s.EMAIL_USE_SSL, s.EMAIL_USE_TLS, s.FRONTEND_URL]))"
    )
    return subprocess.run(
        [sys.executable, "-c", code],
        cwd=BASE_DIR,
        env={
            **os.environ,
            "DJANGO_SECRET_KEY": "test-only",
            "DJANGO_DEBUG": "false",
            **dict.fromkeys(names, ""),
            **variables,
        },
        capture_output=True,
        text=True,
    )


def test_console_email_is_only_for_local_development():
    console = "django.core.mail.backends.console.EmailBackend"

    assert json.loads(load_email_settings(DJANGO_DEBUG="true").stdout)[0] == console
    assert json.loads(load_email_settings().stdout)[0] == "smtp"


@pytest.mark.parametrize(("port", "ssl"), [("465", True), ("587", False)])
def test_email_connection_is_always_encrypted(port, ssl):
    result = load_email_settings(
        EMAIL_HOST="smtp.example.com",
        EMAIL_PORT=port,
        FRONTEND_URL="https://front.example/",
        DEFAULT_FROM_EMAIL="Tilqor <no-reply@example.com>",
    )

    assert json.loads(result.stdout) == ["smtp", ssl, not ssl, "https://front.example"]


def test_production_email_needs_the_frontend_address():
    result = load_email_settings(EMAIL_HOST="smtp.example.com")

    assert result.returncode != 0
    assert "FRONTEND_URL" in result.stderr
