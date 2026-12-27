from django.conf import settings
from django.db import models


class DailyTest(models.Model):
    """One day's questions, stored so that every participant gets the same test all day."""

    date = models.DateField(unique=True)
    # Built by apps.practice.domain.build_questions; includes the index of the correct option.
    questions = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"Daily test {self.date}"


class TestAttempt(models.Model):
    """A participant's single attempt at a daily test."""

    # Not a pytest class, despite the name.
    __test__ = False

    test = models.ForeignKey(DailyTest, on_delete=models.CASCADE, related_name="attempts")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="test_attempts"
    )
    # Chosen option index per question; null means "don't know".
    answers = models.JSONField()
    score = models.PositiveSmallIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["test", "user"], name="one_attempt_per_daily_test"),
        ]

    def __str__(self):
        return f"Attempt #{self.pk} at test #{self.test_id}"
