from collections import defaultdict

from django.conf import settings
from django.db.models import F, Q, Sum

from apps.contributions.domain import normalize_text
from apps.contributions.models import ContributionVersion, Task
from apps.contributions.selectors import eligible_versions
from apps.practice.domain import LevelProgress, PracticeTerm, level_progress
from apps.practice.models import TestAttempt


def _team_versions():
    """Return seed variants still awaiting review; the team checked them before loading.

    Seed accounts have an unusable password, so a registered "seed_9" does not match.
    """
    return ContributionVersion.objects.filter(
        contribution__author__username__regex=r"^seed(_\d+)?$",
        contribution__author__password__startswith="!",
        status__in=[
            ContributionVersion.Status.SUBMITTED,
            ContributionVersion.Status.IN_REVIEW,
        ],
        is_withdrawn=False,
        is_control=False,
    ).filter(
        Q(contribution__task__term__source="") | ~Q(contribution__task__term__licence=""),
        Q(source="") | ~Q(licence=""),
    )


def practice_terms() -> list[PracticeTerm]:
    """Return terms with a known answer: an accepted variant, else the team's own variant."""

    def term_versions(queryset):
        return list(
            queryset.filter(contribution__task__type=Task.Type.TERM)
            .annotate(term_id=F("contribution__task__term_id"))
            .select_related("contribution__task__term")
            .order_by("pk")
        )

    accepted = term_versions(eligible_versions())
    answers: dict[int, tuple[ContributionVersion, bool]] = {}
    for version in accepted:
        recommended_id = version.contribution.task.term.recommended_version_id
        if version.term_id not in answers or version.pk == recommended_id:
            answers[version.term_id] = (version, True)
    for version in term_versions(_team_versions()):
        term = version.contribution.task.term
        # Skip variants spelled exactly like the Russian term when another one exists.
        current = answers.get(version.term_id)
        if current is None or (
            not current[1] and normalize_text(current[0].text_kk) == normalize_text(term.text_ru)
        ):
            answers[version.term_id] = (version, False)

    variants: dict[int, set[str]] = defaultdict(set)
    known = (
        ContributionVersion.objects.filter(contribution__task__term_id__in=answers)
        .exclude(status=ContributionVersion.Status.REJECTED)
        .exclude(is_control=True)
        .values_list("contribution__task__term_id", "text_kk")
    )
    for term_id, text_kk in known:
        variants[term_id].add(text_kk)

    terms = []
    for term_id, (version, is_verified) in sorted(answers.items()):
        term = version.contribution.task.term
        terms.append(
            PracticeTerm(
                term_id=term_id,
                text_ru=term.text_ru,
                definition=term.definition,
                domain=term.domain,
                answer_kk=version.text_kk,
                variants_kk=frozenset(variants[term_id]),
                is_verified=is_verified,
            )
        )
    return terms


def user_progress(user) -> LevelProgress:
    """Return the practice level, counted from stored attempts, so missed days cost nothing."""
    total = TestAttempt.objects.filter(user=user).aggregate(total=Sum("score"))["total"]
    return level_progress(
        total or 0,
        first_size=settings.PRACTICE_FIRST_LEVEL_POINTS,
        size_step=settings.PRACTICE_LEVEL_STEP,
    )
