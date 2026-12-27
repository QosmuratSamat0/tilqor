"""Build seed and evaluation files from the open ru-kk samples (Tatoeba and KazParC).

Input:  data/sources/tatoeba_ru_kk.tsv  (tab-separated, no header, columns in COLUMNS)
        data/sources/kazparc_ru_kk.csv  (made by scripts/seed/select_kazparc.py)
Output: data/seed/sentences.csv            - Russian sentences for translation tasks
        data/evaluation/reference_ru_kk.csv - Kazakh reference translations

The Kazakh side is NOT loaded into the platform as accepted data. Users translate the
Russian sentence blind (FR-04); the source translation is kept only as a reference label
for the evaluation (FR-25).

Sentences used in data/evaluation/records_draft.csv are left out of sentences.csv, so that
the evaluation stays independent of what users see on the site (TIL-30). After changing the
sources, run this script, then scripts/evaluation/build_records.py, then this script again.

Usage (from the repository root):
    python scripts/seed/build_seed.py
"""

import csv
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SOURCE = REPO / "data" / "sources" / "tatoeba_ru_kk.tsv"
KAZPARC = REPO / "data" / "sources" / "kazparc_ru_kk.csv"
KAZPARC_URL = "https://huggingface.co/datasets/issai/kazparc"
SEED_DIR = REPO / "data" / "seed"
EVAL_DIR = REPO / "data" / "evaluation"
EVAL_RECORDS = EVAL_DIR / "records_draft.csv"

COLUMNS = [
    "domain", "ru_id", "text_ru", "ru_owner", "kk_id", "text_kk", "kk_owner", "licence_code",
]
LICENCES = {"BY": "CC BY 2.0 FR", "CC0": "CC0 1.0"}

# The keyword filter that picked the domains is rough. These IDs were moved by hand.
DOMAIN_FIXES = {
    # "программа" in the sense of a plan or a concert, not software
    1551806: "everyday", 1565636: "everyday", 1578872: "everyday",
    2079828: "everyday", 2871944: "everyday",
    # idioms, proverbs and wishes that only contain "зуб" or "здоровье"
    1523052: "everyday", 1565361: "everyday", 1565398: "everyday", 1573795: "everyday",
    2483820: "everyday", 2683747: "everyday", 2802570: "everyday", 4470563: "everyday",
    4470672: "everyday", 4678066: "everyday", 5308162: "everyday", 5443866: "everyday",
    1553010: "everyday", 1558525: "everyday", 5125271: "everyday", 2818096: "everyday",
    # not engineering
    3091302: "everyday", 2748536: "everyday", 2816403: "everyday", 1553196: "everyday",
    # wrong domain the other way
    2813422: "engineering",
    2319680: "medicine",
}

# Dropped: deaths, crime, disasters, a wrong translation, Latin letters mixed into Kazakh.
EXCLUDE = {
    2075123, 2816556, 2816563, 2748386, 1649675, 8310605,
    3091327, 3092432,
    2162681,
    2742904, 2743034,
}


def read_rows():
    rows = []
    with SOURCE.open(encoding="utf-8") as fh:
        for line_no, line in enumerate(fh, start=1):
            line = line.rstrip("\n")
            if not line:
                continue
            parts = line.split("\t")
            if len(parts) != len(COLUMNS):
                raise ValueError(f"{SOURCE.name}:{line_no}: expected {len(COLUMNS)} columns")
            row = dict(zip(COLUMNS, parts, strict=True))
            row["ru_id"] = int(row["ru_id"])
            row["kk_id"] = int(row["kk_id"])
            rows.append(row)
    return rows


# KazParC rows dropped by hand: cut-off fragments, odd translations, court cases,
# and "механизм" / "генератор" used in an economic sense.
KAZPARC_EXCLUDE = {
    "MM058773MM", "MM084569MM", "GN056558GN", "MM108847MM", "MM120250MM", "MM094139MM",
    "MM101114MM", "MM079282MM", "MM084067MM", "MM062947MM", "MM104298MM", "MM046415MM",
    "MM117911MM", "MM101065MM", "MM023990MM", "MM112072MM", "MM012306MM", "MM095955MM",
    "ES016574ES",
}
KAZPARC_DOMAIN_FIXES = {"ES018024ES": "medicine"}


def read_kazparc():
    rows = []
    with KAZPARC.open(encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            if r["kazparc_id"] in KAZPARC_EXCLUDE:
                continue
            rows.append({
                "key": r["kazparc_id"],
                "domain": KAZPARC_DOMAIN_FIXES.get(r["kazparc_id"], r["domain"]),
                "text_ru": r["text_ru"],
                "text_kk": r["text_kk"],
                "source_url": KAZPARC_URL,
                "licence": "CC BY 4.0",
                "attribution": f"KazParC, ISSAI (Nazarbayev University), {r['kazparc_id']}",
                "reference_origin": "kazparc_human_translation",
            })
    return rows


def attribution(row):
    ru_owner = row["ru_owner"] or "unknown"
    kk_owner = row["kk_owner"] or "unknown"
    return f"Tatoeba #{row['ru_id']} ({ru_owner}); kk #{row['kk_id']} ({kk_owner})"


def evaluation_sentences():
    if not EVAL_RECORDS.exists():
        print(f"{EVAL_RECORDS.name} not found: run build_records.py, then this script again.")
        return set()
    with EVAL_RECORDS.open(encoding="utf-8-sig", newline="") as fh:
        return {r["text_ru"] for r in csv.DictReader(fh) if r["type"] == "translation"}


def main():
    rows = []
    for r in read_rows():
        if r["ru_id"] in EXCLUDE:
            continue
        rows.append({
            "key": str(r["ru_id"]),
            "domain": DOMAIN_FIXES.get(r["ru_id"], r["domain"]),
            "text_ru": r["text_ru"],
            "text_kk": r["text_kk"],
            "source_url": f"https://tatoeba.org/en/sentences/show/{r['ru_id']}",
            "licence": LICENCES[r["licence_code"]],
            "attribution": attribution(r),
            "reference_origin": "tatoeba_community_not_expert_checked",
        })
    seen = {r["text_ru"] for r in rows}
    rows += [r for r in read_kazparc() if r["text_ru"] not in seen]
    rows.sort(key=lambda r: (r["domain"], r["key"]))

    held_out = evaluation_sentences()
    seed_rows = [r for r in rows if r["text_ru"] not in held_out]

    SEED_DIR.mkdir(parents=True, exist_ok=True)
    EVAL_DIR.mkdir(parents=True, exist_ok=True)

    with (SEED_DIR / "sentences.csv").open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(
            ["text_ru", "domain", "source_url", "licence", "attribution", "is_original"]
        )
        for r in seed_rows:
            writer.writerow([r["text_ru"], r["domain"], r["source_url"], r["licence"],
                             r["attribution"], "false"])

    with (EVAL_DIR / "reference_ru_kk.csv").open("w", encoding="utf-8", newline="") as fh:
        writer = csv.writer(fh)
        writer.writerow(["source_id", "domain", "text_ru", "reference_kk", "source_url",
                         "licence", "attribution", "reference_origin"])
        for r in rows:
            writer.writerow([r["key"], r["domain"], r["text_ru"], r["text_kk"], r["source_url"],
                             r["licence"], r["attribution"], r["reference_origin"]])

    counts = {}
    for r in seed_rows:
        counts[r["domain"]] = counts.get(r["domain"], 0) + 1
    print(f"{len(rows)} reference pairs written")
    print(f"{len(seed_rows)} sentences written: {counts}")


if __name__ == "__main__":
    main()
