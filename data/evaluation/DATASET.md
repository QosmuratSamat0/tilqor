# Evaluation dataset (TIL-25)

Input data for the evaluation of the quality model (FR-25, verification plan §6.3). Owner: Dovutbekov Ulykbek.

**Status: draft.** The decisions were suggested by an AI tool and checked by the team (see "Reference labels"). `records.csv` does not exist yet: the names and date of the people who checked the labels are missing, and the blind check is not done.

## Files

| File | What it is |
|---|---|
| `reference_ru_kk.csv` | Licensed ru–kk pairs from Tatoeba and KazParC (see `data/README.md`). The pool the records are taken from |
| `records_draft.csv` | 140 records with every field except `reference_decision`, `labelled_by`, `labelled_at` |
| `labelling_sheet.xlsx` | The empty labelling sheet. Same records, without `error_type`, sources or any hint which items were changed |
| `blind_check_sheet.xlsx` | 40 of the 140 records, empty, for a person who has not seen the AI suggestions |
| `blind_check_result.csv` | Both decisions for each of the 40 records (made by `compare_blind_check.py`) |
| `records.csv` | Final, frozen records with reference decisions (made by `merge_labels.py`) |
| `reference_edits.csv` | The corrected Kazakh text for "edit" records, and comments |

Columns of `records.csv` follow the evaluation command in TIL-26: `id, type, domain, text_ru, text_kk, reference_decision, error_type, is_original, source_url, licence, attribution, labelled_by, labelled_at`.

## What is in the 140 records

| | IT | Medicine | Engineering | Everyday | Total |
|---|---|---|---|---|---|
| Translation, unchanged | 19 | 19 | 19 | 19 | 76 |
| Translation, Russian connector | 6 | 2 | 4 | 4 | 16 |
| Translation, grammar error | 5 | 5 | 5 | 1 | 16 |
| Translation, wrong term | 4 | 4 | 4 | 4 | 16 |
| Term variant, meant to be correct | 3 | 3 | 2 | – | 8 |
| Term variant, wrong term | 3 | 2 | 3 | – | 8 |

The order is shuffled with a fixed seed (20261220) and the IDs (`rec-001` …) are given after shuffling, so the ID says nothing about the item.

`error_type` only says how an item was built. It is not the reference label: an "unchanged" translation from the source can still be wrong, and the labelling decides between `edit` and `reject` for changed ones.

## Sources and licences

| Source | Licence | Records | Attribution in the row |
|---|---|---|---|
| Tatoeba (tatoeba.org) | CC BY 2.0 FR | translations from `sources/tatoeba_ru_kk.tsv` | sentence IDs and usernames |
| KazParC, ISSAI, Nazarbayev University | CC BY 4.0 (stated in the paper, arXiv:2403.19399) | translations from `sources/kazparc_ru_kk.csv` | KazParC row ID |
| Tilqor team | none needed (`is_original=true`) | 16 term variants | "Tilqor team" |

Every Russian sentence has a source URL, a licence and an attribution, or is written by the team (risk R-01, FR-06). Both licences allow changes if they are marked, so every changed row says "Kazakh text changed by the Tilqor team (deliberate error)".

## How the wrong items were made

All changes are written out in `scripts/evaluation/build_records.py`, one sentence per line, so they can be checked.

- **Russian connector:** a Kazakh connector replaced by a Russian one, the way people mix them in speech: бірақ → но, өйткені → потому что, және → и, немесе → или, алайда → однако, сонымен қатар → кроме того, дегенмен → короче.
- **Grammar error:** one error per sentence: a wrong case ending (зауытта → зауытқа), a missing possessive ending (әкем → әке), a plural after a numeral (үш компьютерлер) or a wrong person ending (бара жатыр → бара жатырмын).
- **Wrong term:** one key word replaced by a real Kazakh word with another meaning: тінтуір instead of монитор, қызылша (measles) instead of есекжем (hives), сәулетші (architect) instead of құрылысшы (builder), and so on.
- **Term variants:** 16 short ru → kk term pairs written by the team; 8 meant to be correct (пароль → құпиясөз), 8 with a wrong term (сервер → браузер).

The changes were written by the team and checked by a native speaker (Ulykbek) before labelling.

## Reference labels

**How they were made.** We did not find a Kazakh language teacher or another independent expert. An AI tool suggested a decision for all 140 records, and for `edit` records a corrected text. The team then checked the suggestions. These are AI-suggested, team-checked labels, not expert labels and not blind human labels. The evaluation report must say so.

| | |
|---|---|
| AI tool and version | _to be added_ |
| Checked by (names, Kazakh level) | _to be added_ |
| Date of the check | _to be added_ |
| How many AI suggestions the team changed | _to be added, or "not recorded"_ |

- Decisions: `accept` (correct as is), `edit` (meaning right, fixable error; the corrected text goes to `reference_edits.csv`), `reject` (wrong meaning or term).
- Result: 57 `accept`, 60 `edit`, 23 `reject`. All 32 records with a Russian connector or a grammar error got `edit`; 23 of the 24 with a wrong term got `reject`, one got `edit`.
- On the first sheet, the qualification line must also say that the labels were suggested by AI, for example "native speaker, team member; checked AI-suggested labels". `merge_labels.py` copies it to `labelled_by` in every row.
- `merge_labels.py` stops if any decision, the name, the qualification or the date is missing. Nothing is filled in by default.

### Blind check

A person who checks a ready answer tends to agree with it, so the team's check alone does not show how good the labels are. For this reason 40 records are labelled again from zero.

- `make_blind_check.py` picks the records with a fixed seed (20261226), in proportion to how the items were built: 24 unchanged, 7 wrong term, 5 Russian connector, 4 grammar error.
- The person knows Kazakh well, has not seen the AI suggestions or `records_draft.csv`, and uses no AI.
- `compare_blind_check.py` reports the number of equal decisions, Cohen's kappa and every disagreement. The first answers are kept in `blind_check_result.csv` and are not changed afterwards.
- Disagreements are discussed and the agreed decision goes into the full sheet before freezing. If there are many, all 140 records have to be checked again.

Blind check by: _to be added_ · Date: _to be added_ · Result: _to be added_

## Freezing

1. After `merge_labels.py`, commit `records.csv` and `reference_edits.csv` and write the SHA-256 printed by the script below.
2. From then on `records.csv` is not changed. A correction becomes `records_v2.csv` with its own hash and a note here.
3. The evaluation report must name the version and hash it used.

| Version | Date | Records | SHA-256 of records.csv |
|---|---|---|---|
| v1 | _to be added_ | 140 | _to be added_ |

## Steps

```sh
python scripts/seed/build_seed.py               # pool of licensed pairs
python scripts/evaluation/build_records.py      # records_draft.csv + labelling_sheet.xlsx
python scripts/seed/build_seed.py               # again: removes the 124 evaluation sentences from the site data
# fill in labelling_sheet.xlsx (done: AI suggestions checked by the team)
python scripts/evaluation/make_blind_check.py   # blind_check_sheet.xlsx, 40 records
# a person who has not seen the suggestions fills it in
python scripts/evaluation/compare_blind_check.py path/to/filled_sheet.xlsx path/to/filled_blind_check.xlsx
python scripts/evaluation/merge_labels.py path/to/filled_sheet.xlsx
make evaluate RECORDS=data/evaluation/records.csv   # TIL-26
```

## Known limits

- 140 records is a small sample; results are counts and percentages with a confidence interval, not proof.
- No independent expert. The labels were suggested by AI and checked by the team, so they can repeat mistakes of the AI tool. The blind check covers only 40 of the 140 records.
- Many KazParC sentences are news or image captions, not specialist text.
- Russian connectors and grammar errors were inserted by hand, so they may be cleaner than real user mistakes.
