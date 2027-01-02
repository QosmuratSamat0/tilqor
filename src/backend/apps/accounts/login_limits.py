"""Limits for failed sign-ins, shared by the API and the Django admin (NFR-03, risk R-05)."""

from apps.core.rate_limits import client_ip


def login_limit(request, username: str) -> tuple[str, str]:
    # The case of a username must not give extra attempts.
    return ("login", f"{client_ip(request)}|{username.casefold()}")


def login_limits(request, username: str) -> tuple[tuple[str, str], ...]:
    return (login_limit(request, username), ("login_ip", client_ip(request)))
