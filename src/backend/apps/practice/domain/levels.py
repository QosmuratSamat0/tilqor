from dataclasses import dataclass


@dataclass(frozen=True)
class LevelProgress:
    level: int
    points: int
    # Points collected inside the current level and the points it takes to finish it.
    level_points: int
    level_size: int


def level_progress(points: int, *, first_size: int, size_step: int) -> LevelProgress:
    """Return the level for `points`; each next level takes `size_step` points more."""
    level, collected, size = 1, points, first_size
    while collected >= size:
        collected -= size
        size += size_step
        level += 1
    return LevelProgress(level=level, points=points, level_points=collected, level_size=size)
