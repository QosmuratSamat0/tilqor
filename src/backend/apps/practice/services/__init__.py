from datetime import timedelta
from random import Random

from django.conf import settings
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.contributions.models import Task
from apps.practice.domain import (
    KindValue,
    PracticeTerm,
    build_question,
    build_questions,
    count_correct,
    is_known_variant,
)
from apps.practice.errors import PracticeConflict, PracticeError, PracticeNotFound
from apps.practice.models import DailyTest, TestAttempt
from apps.practice.selectors import practice_terms


def _build_result(test: DailyTest, attempt: TestAttempt) -> dict:
    return {
        "score": attempt.score,
        "total": len(test.questions),
        "answers": [
            {
                "chosen": chosen,
                "correct": question["correct"],
                "is_correct": chosen == question["correct"],
                "is_verified": question["is_verified"],
                "term_id": question["term_id"],
            }
            for question, chosen in zip(test.questions, attempt.answers, strict=True)
        ],
    }


def _task_question(task_id: int) -> tuple[PracticeTerm, dict]:
    term_id = (
        Task.objects.filter(pk=task_id, is_active=True, type=Task.Type.TERM)
        .values_list("term_id", flat=True)
        .first()
    )
    terms = practice_terms() if term_id else []
    term = next((item for item in terms if item.term_id == term_id), None)
    question = term and build_question(
        term, terms, kind=KindValue.RU_TO_KK, rng=Random(f"task-{task_id}")
    )
    if not question:
        raise PracticeNotFound("No question for this task.", code="not_found")
    return term, question


def get_task_question(*, task_id: int) -> dict:
    """Return a multiple-choice question for a term task (nothing is stored)."""
    return _task_question(task_id)[1]


def check_task_answer(*, task_id: int, answer: str | None) -> dict:
    """Check an answer by its text, so a changed set of options cannot shift the result."""
    term, question = _task_question(task_id)
    return {
        "is_correct": answer is not None and is_known_variant(term, answer),
        "correct_text": term.answer_kk,
        "is_verified": question["is_verified"],
    }


def get_today_test(*, user) -> dict:
    """Return today's test without answers, plus the user's result once completed."""
    today = timezone.localdate()
    test = DailyTest.objects.filter(date=today).first()
    if test is None:
        questions = build_questions(
            practice_terms(),
            count=settings.DAILY_TEST_QUESTIONS,
            rng=Random(today.isoformat()),
        )
        if not questions:
            # Nothing is stored, so the test appears as soon as there are enough terms.
            return {"id": None, "date": today, "questions": [], "result": None}
        test, _ = DailyTest.objects.get_or_create(date=today, defaults={"questions": questions})
    attempt = TestAttempt.objects.filter(test=test, user=user).first()
    return {
        "id": test.pk,
        "date": test.date,
        # The serializer drops the correct option.
        "questions": test.questions,
        "result": _build_result(test, attempt) if attempt else None,
    }


def submit_attempt(*, user, test_id: int, answers: list[int | None]) -> dict:
    """Score and store the user's only attempt at a daily test."""
    test = DailyTest.objects.filter(pk=test_id).first()
    if test is None:
        raise PracticeNotFound("Test not found.", code="not_found")
    # Yesterday's test is still accepted, for those who started it before midnight.
    if test.date < timezone.localdate() - timedelta(days=1):
        raise PracticeConflict("This test is closed.", code="test_closed")
    if len(answers) != len(test.questions):
        raise PracticeError(
            "Send one answer per question.", field="answers", code="answers_mismatch"
        )
    try:
        with transaction.atomic():
            attempt = TestAttempt.objects.create(
                test=test,
                user=user,
                answers=answers,
                score=count_correct(test.questions, answers),
            )
    except IntegrityError as exc:
        raise PracticeConflict(
            "You have already completed this test.", code="test_already_completed"
        ) from exc
    return _build_result(test, attempt)
