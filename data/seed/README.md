# Seed data (TIL-30)

Files loaded by `python manage.py load_seed`. Owner: Dovutbekov Ulykbek.

| File | Rows | Where it comes from | Licence |
|---|---|---|---|
| `terms.csv` | 50 terms (IT 13, medicine 13, engineering 12, everyday 12) | Written for Tilqor, no external source | none needed |
| `connectors.csv` | 10 connectors with example sentences | Written for Tilqor, no external source | none needed |
| `sentences.csv` | 294 Russian sentences | Tatoeba and KazParC, see [data/README.md](../README.md) | in each row |

## Words with several meanings

`terms.csv` has an optional `meaning` column: a short Russian label of 1 to 3 words, at most 40 characters. A file without the column still loads.

- One meaning is one row. Fill in `meaning` only when the same `text_ru` has more than one row, in any domain. Then every one of those rows needs a label, for example `лук` + `овощ` and `лук` + `оружие`.
- A term is found by `text_ru` + `domain` + `meaning`. Loading the same file again creates no duplicates.
- If the word is already in the database without a label, add the label to that term in the admin first. Otherwise the command stops with the line number.

The current 50 terms have one meaning each, so the column is not used yet.

## Terms and connectors are proposals

- The terms, definitions, Kazakh variants and example sentences were checked by a team member. No independent expert has checked them.
- An empty `source` and `licence` means that the row has no external source. These variants are proposals, not official terms. Nothing was copied from a dictionary or term portal.
- If a variant is confirmed in an external source, add `source`, `licence` and, for terms, the optional `source_url` column. Rows without a clear licence are not imported (risk R-01).
- Loading does not publish anything. Term variants go through the normal review; a moderator publishes connector hints.
- The 16 terms of the evaluation set (TIL-25) and its 124 sentences are not used here, so the evaluation stays independent.

Checked by: Dovutbekov Ulykbek · Date: 2026-12-26
