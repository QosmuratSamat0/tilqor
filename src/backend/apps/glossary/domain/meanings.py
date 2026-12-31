"""Rules for short meaning labels such as "овощ" in "лук · овощ"."""

from apps.contributions.domain import normalize_text

MEANING_MAX_LENGTH = 40
MEANING_MAX_WORDS = 3


def normalize_meaning(value: str) -> str:
    """Return the label in NFC with single spaces between words."""
    return " ".join(normalize_text(value).split())


def meaning_format_error(value: str) -> str | None:
    """Return why a label is too long, or None if it is valid. An empty label is valid."""
    if len(value) > MEANING_MAX_LENGTH:
        return f"Meaning exceeds {MEANING_MAX_LENGTH} characters."
    if len(value.split()) > MEANING_MAX_WORDS:
        return f"Meaning must have at most {MEANING_MAX_WORDS} words."
    return None


def missing_label_error(text_ru: str) -> str:
    return f"The word '{text_ru}' has several entries, so each one needs a meaning label."
