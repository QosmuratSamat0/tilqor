"""Practice levels: thresholds and points counted from daily test attempts."""

from datetime import date, timedelta

import pytest

from apps.practice.domain import level_progress
from apps.practice.models import DailyTest, TestAttempt

PROGRESS_URL = "/api/practice/progress/"


@pytest.mark.parametrize(
    ("points", "level", "level_points", "level_size"),
    [
        (0, 1, 0, 50),
        # Three perfect tests are not enough for the second level.
        (30, 1, 30, 50),
        (49, 1, 49, 50),
        (50, 2, 0, 70),
        (119, 2, 69, 70),
        (120, 3, 0, 90),
        (1170, 10, 0, 230),
    ],
)
def test_each_level_takes_more_points(points, level, level_points, level_size):
    progress = level_progress(points, first_size=50, size_step=20)
    assert (progress.level, progress.level_points, progress.level_size) == (
        level,
        level_points,
        level_size,
    )


@pytest.mark.django_db
def test_progress_counts_own_attempts_and_ignores_missed_days(api_client, make_user):
    assert api_client.get(PROGRESS_URL).status_code == 403

    user, other = make_user(), make_user(username="other")
    api_client.force_authenticate(user)
    assert api_client.get(PROGRESS_URL).json() == {
        "level": 1,
        "points": 0,
        "level_points": 0,
        "level_size": 50,
    }

    # Six tests of nine points with a week between them.
    for number in range(6):
        day = date(2026, 1, 1) + timedelta(days=7 * number)
        test = DailyTest.objects.create(date=day, questions=[])
        TestAttempt.objects.create(test=test, user=user, answers=[], score=9)
        TestAttempt.objects.create(test=test, user=other, answers=[], score=1)
    assert api_client.get(PROGRESS_URL).json() == {
        "level": 2,
        "points": 54,
        "level_points": 4,
        "level_size": 70,
    }
