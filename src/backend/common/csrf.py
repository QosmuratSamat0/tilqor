from rest_framework.authentication import SessionAuthentication


class CsrfProtectedMixin:
    """Require a CSRF token from anonymous users too; DRF checks only signed-in users (NFR-03)."""

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        SessionAuthentication().enforce_csrf(request)
