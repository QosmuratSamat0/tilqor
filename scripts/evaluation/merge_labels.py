"""Merge the labeller's decisions into the evaluation records and freeze them.

Reads the filled labelling sheet, checks that every record has a decision and that the
labeller's name, qualification and date are given, then writes:
    data/evaluation/records.csv          - records with reference_decision, labelled_by/at
    data/evaluation/reference_edits.csv  - the labeller's corrected text for "edit" records
and prints the SHA-256 of records.csv for DATASET.md (the frozen version).

Nothing is filled in automatically: a missing decision stops the script.

Usage (from the repository root):
    python scripts/evaluation/merge_labels.py path/to/filled_sheet.xlsx
"""

import csv
import hashlib
import sys
from datetime import date, datetime
from pathlib import Path

from openpyxl import load_workbook

REPO = Path(__file__).resolve().parents[2]
DRAFT = REPO / "data" / "evaluation" / "records_draft.csv"
RECORDS = REPO / "data" / "evaluation" / "records.csv"
EDITS = REPO / "data" / "evaluation" / "reference_edits.csv"
DECISIONS = {"accept", "edit", "reject"}


def labeller_info(sheet):
    found = {}
    for (value,) in sheet.iter_rows(min_col=1, max_col=1, values_only=True):
        if not isinstance(value, str):
            continue
        for key, prefix in (("name", "ФИО:"), ("qualification", "Квалификация"),
                            ("date", "Дата разметки:")):
            if value.startswith(prefix):
                found[key] = value.split(":", 1)[1].strip()
    missing = [k for k in ("name", "qualification", "date") if not found.get(k)]
    if missing:
        sys.exit(f"Labeller {', '.join(missing)} missing on the instruction sheet.")
    return found


def parse_date(text):
    for fmt in ("%Y-%m-%d", "%d.%m.%Y"):
        try:
            return datetime.strptime(text, fmt).date().isoformat()
        except ValueError:
            pass
    sys.exit(f"Labelling date '{text}' must look like 2026-12-25 or 25.12.2026.")


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    wb = load_workbook(sys.argv[1], data_only=True)
    info = labeller_info(wb["Инструкция"])
    labelled_at = parse_date(info["date"])
    if labelled_at > date.today().isoformat():
        sys.exit("Labelling date is in the future.")
    labelled_by = f"{info['name']} ({info['qualification']})"

    labels, problems = {}, []
    for row in wb["Разметка"].iter_rows(min_row=2, values_only=True):
        record_id, decision, corrected, comment = row[0], row[5], row[6], row[7]
        if not record_id:
            continue
        decision = (decision or "").strip().lower()
        if decision not in DECISIONS:
            problems.append(f"{record_id}: decision '{decision}'")
            continue
        if decision == "edit" and not (corrected or "").strip():
            problems.append(f"{record_id}: edit without corrected text")
        labels[record_id] = (decision, (corrected or "").strip(), (comment or "").strip())

    with DRAFT.open(encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        fields = reader.fieldnames
        records = list(reader)
    missing = [r["id"] for r in records if r["id"] not in labels]
    if missing:
        problems.append(f"no row in the sheet for: {', '.join(missing)}")
    if problems:
        sys.exit("Labelling sheet is not complete:\n  " + "\n  ".join(problems))

    for r in records:
        r["reference_decision"] = labels[r["id"]][0]
        r["labelled_by"] = labelled_by
        r["labelled_at"] = labelled_at

    with RECORDS.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(records)
    with EDITS.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(["id", "corrected_kk", "comment"])
        for record_id, (decision, corrected, comment) in sorted(labels.items()):
            if decision == "edit" or comment:
                writer.writerow([record_id, corrected, comment])

    counts = {}
    for r in records:
        counts[r["reference_decision"]] = counts.get(r["reference_decision"], 0) + 1
    digest = hashlib.sha256(RECORDS.read_bytes()).hexdigest()
    print(f"{len(records)} records labelled by {labelled_by} on {labelled_at}: {counts}")
    print(f"records.csv SHA-256: {digest}")


if __name__ == "__main__":
    main()
