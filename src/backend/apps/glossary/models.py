from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models

from apps.contributions.domain import normalize_text
from apps.glossary.domain.meanings import (
    MEANING_MAX_LENGTH,
    meaning_format_error,
    missing_label_error,
    normalize_meaning,
)
from common.choices import Domain


class Term(models.Model):
    """A Russian term whose Kazakh variants are proposed and verified by users."""

    text_ru = models.CharField(max_length=200)
    # Short Russian label, filled in only when the word has more than one entry.
    meaning = models.CharField(max_length=MEANING_MAX_LENGTH, blank=True, default="")
    definition = models.TextField(blank=True)
    domain = models.CharField(max_length=20, choices=Domain.choices)
    source = models.CharField(max_length=255, blank=True)
    source_url = models.URLField(blank=True)
    licence = models.CharField(max_length=100, blank=True)
    # Chosen by a moderator among accepted variants (FR-18).
    recommended_version = models.ForeignKey(
        "contributions.ContributionVersion",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="recommended_for",
    )
    recommended_reason = models.TextField(blank=True)
    recommended_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="recommended_terms",
    )
    recommended_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["text_ru", "domain", "meaning"],
                name="unique_term_per_domain_meaning",
                violation_error_message=(
                    "A term with this word, domain and meaning already exists."
                ),
            ),
        ]
        ordering = ["text_ru", "meaning"]

    def __str__(self):
        return f"{self.text_ru} · {self.meaning}" if self.meaning else self.text_ru

    def clean(self):
        """Require a label on every entry of a word that has several entries, in any domain."""
        super().clean()
        self.text_ru = normalize_text(self.text_ru)
        self.meaning = normalize_meaning(self.meaning)
        if error := meaning_format_error(self.meaning):
            raise ValidationError({"meaning": error})

        same_word = Term.objects.filter(text_ru=self.text_ru)
        others = same_word.exclude(pk=self.pk)
        if not self.meaning:
            if others.exists():
                raise ValidationError({"meaning": missing_label_error(self.text_ru)})
            return
        # Entries that already share a word can be labelled one after another.
        joins_word = self.pk is None or not same_word.filter(pk=self.pk).exists()
        if joins_word and others.filter(meaning="").exists():
            raise ValidationError(
                {
                    "meaning": (
                        f"{missing_label_error(self.text_ru)} "
                        "Add a label to the existing entry first."
                    )
                }
            )


class ConnectorHint(models.Model):
    """A Russian connector with a Kazakh equivalent and sentence pair (FR-19)."""

    text_ru = models.CharField(max_length=255)
    text_kk = models.CharField(max_length=255)
    example_kk = models.TextField()
    example_ru = models.TextField()
    source = models.CharField(max_length=255, blank=True)
    licence = models.CharField(max_length=100, blank=True)
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["text_ru", "text_kk"],
                name="unique_connector_hint",
            ),
        ]
        ordering = ["pk"]

    def __str__(self):
        return f"{self.text_ru} → {self.text_kk}"
