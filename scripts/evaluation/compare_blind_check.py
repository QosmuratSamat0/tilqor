"""Compare the blind check with the AI-suggested, team-checked labels.

Writes data/evaluation/blind_check_result.csv and prints the agreement, Cohen's kappa
and every disagreement. Does not change any label.

Usage (from the repository root):
    python scripts/evaluation/compare_blind_check.py filled_sheet.xlsx filled_blind_check.xlsx
"""

import csv
import sys
from collections import Counter

from build_records import DRAFT, REPO
from make_blind_check import pick
from merge_labels import DECISIONS
from openpyxl import load_workbook

RESULT = REPO / "data" / "evaluation" / "blind_check_result.csv"


def read_decisions(path):
    decisions = {}
    sheet = load_workbook(path, data_only=True)["Разметка"]
    for row in sheet.iter_rows(min_row=2, max_col=8, values_only=True):
        if row[0]:
            if row[0] in decisions:
                sys.exit(f"{path}: {row[0]} appears twice.")
            decisions[row[0]] = (row[5] or "").strip().lower()
    return decisions


def cohen_kappa(pairs):
    total = len(pairs)
    observed = sum(a == b for a, b in pairs) / total
    left, right = Counter(a for a, _ in pairs), Counter(b for _, b in pairs)
    expected = sum(left[d] * right[d] for d in DECISIONS) / total**2
    return None if expected == 1 else (observed - expected) / (1 - expected)


def main():
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    labels, blind = read_decisions(sys.argv[1]), read_decisions(sys.argv[2])
    with DRAFT.open(encoding="utf-8-sig", newline="") as fh:
        sample = pick(list(csv.DictReader(fh)))
    ids = {r["id"] for r in sample}
    if set(blind) != ids:
        sys.exit("The blind check sheet does not contain exactly the 40 sampled records.")
    bad = [i for i in sorted(ids) if blind[i] not in DECISIONS or labels.get(i) not in DECISIONS]
    if bad:
        sys.exit(f"No valid decision for: {', '.join(bad)}")

    with RESULT.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(["id", "suggested_and_checked", "blind"])
        writer.writerows((i, labels[i], blind[i]) for i in sorted(ids))

    pairs = [(labels[r["id"]], blind[r["id"]]) for r in sample]
    same = sum(a == b for a, b in pairs)
    kappa = cohen_kappa(pairs)
    print(f"Equal decisions: {same}/{len(pairs)} ({same / len(pairs):.0%})")
    print(f"Cohen's kappa: {'undefined' if kappa is None else format(kappa, '.2f')}")
    for r in sample:
        if labels[r["id"]] != blind[r["id"]]:
            print(f"{r['id']}: {labels[r['id']]} -> {blind[r['id']]} | "
                  f"{r['text_ru']} | {r['text_kk']}")


if __name__ == "__main__":
    main()
