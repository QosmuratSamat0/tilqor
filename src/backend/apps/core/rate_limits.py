"""Request limits shared by all workers (NFR-03, risk R-05).

Fixed windows: the first request opens a window, and the counter starts again when it ends.
The limits are in settings.RATE_LIMITS.
"""

import math
from datetime import timedelta
from ipaddress import IPv6Address, IPv6Network, ip_address

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from django.utils.crypto import salted_hmac
from rest_framework.exceptions import Throttled
from rest_framework.throttling import BaseThrottle

from apps.core.models import RateLimitCounter

CLEANUP_BATCH = 100


def client_ip(request) -> str:
    """Return the client address; an IPv6 address is reduced to its /64 network.

    Caddy is the only way to the backend in production. The last X-Forwarded-For value is the
    one Caddy wrote, so values sent by the client are ignored.
    """
    address = request.META.get("REMOTE_ADDR", "")
    if settings.TRUST_PROXY_HEADERS:
        forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "").split(",")[-1].strip()
        address = forwarded or address
    try:
        parsed = ip_address(address)
    except ValueError:
        return "unknown"
    if isinstance(parsed, IPv6Address):
        if parsed.ipv4_mapped:
            return str(parsed.ipv4_mapped)
        # One home connection usually owns a whole /64, so single addresses are easy to change.
        return str(IPv6Network((parsed, 64), strict=False))
    return str(parsed)


def _key(scope: str, identity: str) -> str:
    return salted_hmac(f"rate-limit:{scope}", identity, algorithm="sha256").hexdigest()


def _delete_expired(now) -> None:
    expired = (
        RateLimitCounter.objects.select_for_update(skip_locked=True)
        .filter(expires_at__lt=now)
        .values_list("pk", flat=True)[:CLEANUP_BATCH]
    )
    RateLimitCounter.objects.filter(pk__in=list(expired)).delete()


@transaction.atomic
def consume(*limits: tuple[str, str]) -> None:
    """Count one request in every (scope, identity) limit, or raise Throttled and count nothing."""
    now = timezone.now()
    by_key = {_key(scope, identity): scope for scope, identity in limits}
    # The same order in every request prevents deadlocks.
    keys = sorted(by_key)
    # The upsert changes nothing in an existing row but locks it until the end of the transaction.
    for key in keys:
        RateLimitCounter.objects.bulk_create(
            [RateLimitCounter(key=key, expires_at=now)],
            update_conflicts=True,
            unique_fields=["key"],
            update_fields=["key"],
        )
    counters = list(RateLimitCounter.objects.filter(key__in=keys))

    waits = [
        (counter.expires_at - now).total_seconds()
        for counter in counters
        if counter.expires_at > now
        and counter.count >= settings.RATE_LIMITS[by_key[counter.key]][0]
    ]
    if waits:
        raise Throttled(wait=math.ceil(max(waits)))

    new_window = False
    for counter in counters:
        if counter.expires_at <= now:
            new_window = True
            counter.count = 0
            counter.expires_at = now + timedelta(
                seconds=settings.RATE_LIMITS[by_key[counter.key]][1]
            )
        counter.count += 1
        counter.save(update_fields=["count", "expires_at"])
    if new_window:
        _delete_expired(now)


def refund(*limits: tuple[str, str]) -> None:
    """Take back one request counted by `consume`."""
    for scope, identity in limits:
        RateLimitCounter.objects.filter(key=_key(scope, identity), count__gt=0).update(
            count=F("count") - 1
        )


def clear(*limits: tuple[str, str]) -> None:
    """Forget all requests counted in the given limits."""
    RateLimitCounter.objects.filter(
        key__in=[_key(scope, identity) for scope, identity in limits]
    ).delete()


class UserRateThrottle(BaseThrottle):
    """Counts every request of a signed-in user in one scope; DRF runs it after permissions."""

    scope: str

    def allow_request(self, request, view):
        consume((self.scope, str(request.user.pk)))
        return True


class SubmissionThrottle(UserRateThrottle):
    scope = "submission"


class ReviewThrottle(UserRateThrottle):
    scope = "review"
