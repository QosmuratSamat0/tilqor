"""Django settings for Tilqor.

All environment-specific values come from environment variables (see config.example.env).
No secrets are stored in this file.
"""
import os
import re
from pathlib import Path

from corsheaders.defaults import default_headers

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_DIR = BASE_DIR.parent.parent


def load_env_file(path):
    """Load KEY=VALUE lines from a .env file without overriding variables already set."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip())


load_env_file(REPO_DIR / ".env")


def env(name, default=None):
    return os.environ.get(name, default)


def env_bool(name, default=False):
    value = os.environ.get(name)
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


def env_list(name, default=""):
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


RATE_WINDOW_UNITS = {"s": 1, "m": 60, "h": 3600}


def env_rate(name, default):
    """Parse a limit such as `10/15m` into (requests, window in seconds)."""
    value = env(name) or default
    match = re.fullmatch(r"([1-9]\d*)/([1-9]\d*)([smh])", value.strip())
    if match is None:
        raise RuntimeError(f"{name} must look like 10/15m (units: s, m, h), got {value!r}.")
    count, length, unit = match.groups()
    return int(count), int(length) * RATE_WINDOW_UNITS[unit]


SECRET_KEY = env("DJANGO_SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError(
        "DJANGO_SECRET_KEY is not set. Copy config.example.env to .env and fill it in."
    )

DEBUG = env_bool("DJANGO_DEBUG", default=False)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1")

INSTALLED_APPS = [
    "config.apps.TilqorAdminConfig",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "corsheaders",
    "rest_framework",
    "drf_spectacular",
    "apps.core",
    "apps.accounts",
    "apps.contributions",
    "apps.glossary",
    "apps.practice",
    "apps.verification",
    "apps.exports",
    "apps.evaluation",
]

AUTH_USER_MODEL = "accounts.User"

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": env("POSTGRES_DB", "tilqor"),
        "USER": env("POSTGRES_USER", "tilqor"),
        "PASSWORD": env("POSTGRES_PASSWORD", ""),
        "HOST": env("POSTGRES_HOST", "localhost"),
        "PORT": env("POSTGRES_PORT", "5432"),
    }
}

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Almaty"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
# Served by WhiteNoise in production (no separate web server for static files).
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "EXCEPTION_HANDLER": "common.feedback.exception_handler",
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
}

SPECTACULAR_SETTINGS = {
    "TITLE": "Tilqor API",
    "VERSION": "0.1.0",
    "DESCRIPTION": "Crowdsourcing platform for collecting and verifying Kazakh language data.",
    "SERVE_INCLUDE_SCHEMA": False,
    "SERVE_PERMISSIONS": ["rest_framework.permissions.AllowAny"],
    "COMPONENT_SPLIT_REQUEST": True,
    # One schema name for the review reason codes used by reviews and decision_reasons (TIL-36).
    "ENUM_NAME_OVERRIDES": {"ReviewReasonEnum": "apps.verification.choices.ReviewReason"},
}

# Session cookies are not readable from JavaScript (NFR-03).
SESSION_COOKIE_HTTPONLY = True
CSRF_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_DOMAIN = env("DJANGO_CSRF_COOKIE_DOMAIN") or None

# Same-site frontend on a different origin; an empty allowlist keeps CORS off locally.
CORS_ALLOWED_ORIGINS = env_list("DJANGO_CORS_ALLOWED_ORIGINS")
CORS_ALLOW_CREDENTIALS = True
# Includes x-csrftoken, so unsafe requests can pass their preflight unchanged.
CORS_ALLOW_HEADERS = default_headers

# Production behind Caddy (TIL-34). Caddy terminates HTTPS and redirects HTTP to HTTPS (NFR-03).
CSRF_TRUSTED_ORIGINS = env_list("DJANGO_CSRF_TRUSTED_ORIGINS")
# Also decides whether the client address is read from X-Forwarded-For (rate limits).
TRUST_PROXY_HEADERS = env_bool("DJANGO_SECURE_PROXY")
if TRUST_PROXY_HEADERS:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
SECURE_HSTS_SECONDS = int(env("DJANGO_SECURE_HSTS_SECONDS", "0"))

# Request limits (NFR-03, risk R-05): (requests, window in seconds). Limits per IP address are
# higher, because students in one classroom can share an address.
RATE_LIMITS = {
    "login": env_rate("RATE_LIMIT_LOGIN", "10/15m"),
    "login_ip": env_rate("RATE_LIMIT_LOGIN_IP", "100/1h"),
    "register": env_rate("RATE_LIMIT_REGISTER", "20/1h"),
    "password_reset": env_rate("RATE_LIMIT_PASSWORD_RESET", "5/1h"),
    "password_reset_ip": env_rate("RATE_LIMIT_PASSWORD_RESET_IP", "20/1h"),
    "submission": env_rate("RATE_LIMIT_SUBMISSION", "60/1h"),
    "review": env_rate("RATE_LIMIT_REVIEW", "120/1h"),
}

# Password reset by email (FR-01). A link works once and for 1 hour.
PASSWORD_RESET_TIMEOUT = 60 * 60
# Address of the frontend, used in the link.
FRONTEND_URL = (env("FRONTEND_URL") or "http://localhost:5173").rstrip("/")
EMAIL_HOST = env("EMAIL_HOST") or ""
EMAIL_PORT = int(env("EMAIL_PORT") or "587")
EMAIL_HOST_USER = env("EMAIL_HOST_USER") or ""
EMAIL_HOST_PASSWORD = env("EMAIL_HOST_PASSWORD") or ""
# The connection is always encrypted: TLS from the start on port 465, STARTTLS on other ports.
EMAIL_USE_SSL = EMAIL_PORT == 465
EMAIL_USE_TLS = not EMAIL_USE_SSL
EMAIL_TIMEOUT = 10
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL") or "Tilqor <no-reply@localhost>"
if DEBUG and not EMAIL_HOST:
    # Local development only: in production the console would put reset links into the logs.
    EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
if EMAIL_HOST and not DEBUG and not (env("FRONTEND_URL") and env("DEFAULT_FROM_EMAIL")):
    raise RuntimeError("EMAIL_HOST also needs FRONTEND_URL and DEFAULT_FROM_EMAIL.")

# Tasks and contributions (FR-03, FR-07).
CONTRIBUTION_MAX_LENGTH_TRANSLATION = 1000
CONTRIBUTION_MAX_LENGTH_TERM = 200
RUSSIAN_CONNECTORS = ["и", "но", "что", "потому что", "который", "или", "если"]
TASK_LIST_PAGE_SIZE = 20

# Daily practice test.
DAILY_TEST_QUESTIONS = 10

# Publication terms and dataset licence (FR-06, FR-20, NFR-12).
PUBLICATION_TERMS_VERSION = "2026-11"
DATASET_LICENCE = "CC BY 4.0"
