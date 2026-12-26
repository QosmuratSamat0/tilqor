"""Pick 40 records for a blind check of the AI-suggested, team-checked labels.

The sample keeps the proportions of how the items were built (error_type) and uses a
fixed seed. The sheet has no decisions and no hint which items were changed.

Usage (from the repository root):
    python scripts/evaluation/make_blind_check.py
"""

import csv
import random
import sys

from build_records import DRAFT, REPO, write_sheet

SHEET = REPO / "data" / "evaluation" / "blind_check_sheet.xlsx"
SEED = 20261226
SAMPLE = {"": 24, "wrong_term": 7, "russian_connector": 5, "grammar": 4}


def pick(records):
    rng = random.Random(SEED)
    chosen = []
    for error_type, count in SAMPLE.items():
        group = [r for r in records if r["error_type"] == error_type]
        chosen += rng.sample(group, count)
    rng.shuffle(chosen)
    return chosen


def main():
    if SHEET.exists():
        sys.exit(f"{SHEET.name} already exists; it may be filled in. Move it away first.")
    with DRAFT.open(encoding="utf-8-sig", newline="") as fh:
        chosen = pick(list(csv.DictReader(fh)))
    write_sheet(chosen, SHEET)
    print(f"{len(chosen)} records written to {SHEET}")


if __name__ == "__main__":
    main()
