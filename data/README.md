# Data

Seed data for the platform and reference data for the evaluation. Owner: Dovutbekov Ulykbek (W-03, risk R-01).

## Folders

| Path | What it is |
|---|---|
| `sources/` | Raw rows taken from external sources, with their IDs and authors |
| `seed/` | Files read by `python manage.py load_seed` (`terms.csv`, `sentences.csv`, `connectors.csv`) |
| `evaluation/` | Reference translations for the evaluation (FR-25); never loaded as accepted data. The `reference_origin` column says where each one comes from |

`scripts/seed/build_seed.py` turns the files in `sources/` into `seed/sentences.csv` and `evaluation/reference_ru_kk.csv`. Run it from the repository root after changing a source file. `scripts/seed/select_kazparc.py` makes `sources/kazparc_ru_kk.csv` from the KazParC download.

Current numbers: 418 reference pairs. 124 of them are in the evaluation set and are left out of `seed/sentences.csv`, so users never see them as tasks. The other 294 are translation tasks (IT 42, medicine 68, engineering 52, everyday 132).

## Sources

### Tatoeba (used)

- What: 268 Russian sentences with a Kazakh translation, taken on 2026-12-20 through the Tatoeba API (`lang=rus`, translations in `kaz`). Unapproved sentences, Kazakh written in Latin script and sentences longer than 110 characters were skipped. 11 more rows were dropped by hand (deaths, crime, disasters, one wrong translation, Latin letters inside Kazakh words), so 257 are used.
- Licence: CC BY 2.0 FR (https://creativecommons.org/licenses/by/2.0/fr/). Every row keeps the sentence ID and the username of the author, as Tatoeba asks for attribution.
- Domains: picked with Russian keywords and then fixed by hand (`DOMAIN_FIXES` in the script). Tatoeba is mostly everyday language, so IT (19), medicine (47) and engineering (31) are thin.
- How it is used: only the Russian sentence becomes a translation task. Users translate it without seeing the Tatoeba translation (FR-04). The Kazakh side goes to `evaluation/` as a reference label.
- Limits: Tatoeba translations are written by volunteers and are not checked by an expert. Many rows come from one contributor (ABChessel). The evaluation report has to say which references come from Tatoeba.

### KazParC (used)

- ISSAI, Nazarbayev University. The paper (Yeshpanov et al., LREC-COLING 2024, arXiv:2403.19399) says the corpus is released under CC BY 4.0. The Hugging Face dataset card does not state a licence, so the paper is the evidence.
- The files on Hugging Face are gated. Access was requested from the account Ulykbek1717 on 2026-12-20; the conditions only ask to share the HF email and username with the authors.
- File used: `kazparc/09_kazparc_valid_kk_ru.csv` (72,697 human-translated pairs). The raw file is not committed (29.5 MB); only the selected rows are.
- Selection: Russian keywords for IT, medicine and engineering, only the `edu_and_sci`, `general` and `mass_media` parts, 25-150 characters, no deaths, crime, war or politicians. 60 rows per domain in a fixed (MD5 of the ID) order, then 19 rows dropped by hand (`KAZPARC_EXCLUDE` in `build_seed.py`): cut-off fragments, odd translations, court cases, "механизм" in an economic sense.
- Never use the `sync/` files: they are machine-translated with Google Translate.
- Limits: many sentences are news or image captions ("A man works on a laptop"), not specialist texts. Still better than nothing for IT and engineering, where Tatoeba has almost no sentences.

### Not used

- Wiktionary: CC BY-SA 4.0 / GFDL. ShareAlike would force those records to be exported under CC BY-SA, while our dataset is CC BY 4.0.
- termincom.kz and other state term portals: no open licence found. Reviewers may look terms up there, but entries are not imported.

## Rules for adding data

1. External content needs a source URL, a licence and an attribution in its row. No licence, no import.
2. Team-written rows (`is_original=true`, or an empty `source` for terms) have no licence.
3. Seed data never becomes accepted on load. Terms and sentences go through the normal review and voting.
4. Reference translations stay in `evaluation/` and are not shown to users.
5. `terms.csv` and `connectors.csv` currently contain only the header. Terms and connector hints still have to be written by the team and checked by a native speaker.
