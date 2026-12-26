# Seed data (TIL-30)

Files loaded by `python manage.py load_seed`. Owner: Dovutbekov Ulykbek.

| File | Rows | Where it comes from | Licence |
|---|---|---|---|
| `terms.csv` | 50 terms (IT 13, medicine 13, engineering 12, everyday 12) | Written for Tilqor, no external source | none needed |
| `connectors.csv` | 10 connectors with example sentences | Written for Tilqor, no external source | none needed |
| `sentences.csv` | 294 Russian sentences | Tatoeba and KazParC, see [data/README.md](../README.md) | in each row |

## Terms and connectors are proposals

- The terms, definitions, Kazakh variants and example sentences were drafted with an AI tool (Claude) and then checked by a team member. No independent expert has checked them.
- An empty `source` and `licence` means that the row was written by the team. These variants are proposals, not official terms. Nothing was copied from a dictionary or term portal.
- If a variant is confirmed in an external source, add `source`, `licence` and, for terms, the optional `source_url` column. Rows without a clear licence are not imported (risk R-01).
- Loading does not publish anything. Term variants go through the normal review; a moderator publishes connector hints.
- The 16 terms of the evaluation set (TIL-25) and its 124 sentences are not used here, so the evaluation stays independent.

Checked by: Dovutbekov Ulykbek · Date: 2026-12-26
