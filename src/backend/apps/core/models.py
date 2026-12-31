from django.db import models


class RateLimitCounter(models.Model):
    """Requests counted in the current window for one limit and one client (NFR-03, R-05).

    The table is shared by all gunicorn workers. `key` is a keyed hash, so usernames and
    IP addresses are not stored.
    """

    key = models.CharField(max_length=64, unique=True)
    count = models.PositiveIntegerField(default=0)
    expires_at = models.DateTimeField(db_index=True)

    def __str__(self):
        return f"{self.key[:8]}: {self.count}"
