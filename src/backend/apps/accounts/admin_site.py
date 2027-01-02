"""Django admin with the same limits for failed sign-ins as the API (NFR-03, risk R-05)."""

import math

from django.contrib.admin import AdminSite
from django.contrib.admin.forms import AdminAuthenticationForm
from django.core.exceptions import ValidationError
from rest_framework.exceptions import Throttled

from apps.accounts.login_limits import login_limits
from apps.core.rate_limits import consume, refund


class RateLimitedAdminLoginForm(AdminAuthenticationForm):
    retry_after: int | None = None

    def clean(self):
        username = self.cleaned_data.get("username")
        if username is None or not self.cleaned_data.get("password"):
            return super().clean()
        limits = login_limits(self.request, username)
        try:
            # Counted before the password check, so parallel requests cannot exceed the limit.
            consume(*limits)
        except Throttled as error:
            self.retry_after = error.wait
            raise ValidationError(
                "Too many failed sign-in attempts. Try again in %(minutes)d min.",
                code="throttled",
                params={"minutes": math.ceil(error.wait / 60)},
            ) from error
        # A wrong password or an account without admin access raises here and stays counted.
        cleaned_data = super().clean()
        refund(*limits)
        return cleaned_data


class TilqorAdminSite(AdminSite):
    login_form = RateLimitedAdminLoginForm

    def login(self, request, extra_context=None):
        response = super().login(request, extra_context)
        form = (getattr(response, "context_data", None) or {}).get("form")
        retry_after = getattr(form, "retry_after", None)
        if retry_after is not None:
            response.status_code = 429
            response["Retry-After"] = str(retry_after)
        return response
