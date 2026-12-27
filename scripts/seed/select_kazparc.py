"""Select ru-kk pairs from KazParC for the IT, medicine and engineering domains.

Input is 09_kazparc_valid_kk_ru.csv from https://huggingface.co/datasets/issai/kazparc
(gated: sign in and accept the conditions first). Only human-translated "kazparc/" files;
never the machine-translated "sync/" files.

Usage:
    python scripts/seed/select_kazparc.py 09_kazparc_valid_kk_ru.csv data/sources/kazparc_ru_kk.csv
"""
import csv
import hashlib
import re
import sys
from collections import defaultdict

SRC, OUT = sys.argv[1], sys.argv[2]
PER_DOMAIN = 60
PATTERNS = {
    "it": r"компьютер|программн|программист|программировани|интернет|\bсайт|\bвеб|сервер|"
          r"алгоритм|цифров|искусственн\w* интеллект|смартфон|мобильн\w* приложени|кибер|"
          r"информационн\w* технолог|онлайн|электронн\w* почт|пароль|хакер|"
          r"облачн\w* (?:хранилищ|сервис|технолог|вычислен)|процессор|ноутбук|гаджет|браузер|"
          r"блокчейн|баз\w* данных|социальн\w* сет",
    "medicine": r"\bврач|больниц|пациент|\bлечени|\bлечит|болезн|заболевани|медицин|лекарств|"
                r"диагноз|хирург|клиник|здравоохранени|инфекци|симптом|терапевт|аптек|медсест|"
                r"стоматолог|поликлиник|иммунитет",
    "engineering": r"инженер|двигател|механизм|конструкци|строительств|электроэнерги|"
                   r"электростанци|турбин|генератор|трубопровод|сварк|станок|станк|"
                   r"машиностроени|нефтеперераб|\bмост|бетон|энергосистем|реактор|локомотив|"
                   r"металлург",
}
PATTERNS = {k: re.compile(v, re.I) for k, v in PATTERNS.items()}
BAD = re.compile(
    r"убит|погиб|смерт|скончал|умер|убийств|преступ|террор|взрыв|войн|военн|насили|суицид|"
    r"самоубий|наркот|изнасил|похищ|арест|осужд|тюрьм|катастроф|авари|пострада|полици|"
    r"президент|назарбаев|токаев|путин|депутат|партия|выбор",
    re.I,
)

candidates = defaultdict(list)
seen = set()
with open(SRC, encoding="utf-8") as fh:
    for row in csv.DictReader(fh):
        if row["domain"] in ("legal_docs", "fiction"):
            continue
        ru, kk = row["target_lang"].strip(), row["source_lang"].strip()
        if not (25 <= len(ru) <= 150) or not kk or not ru[0].isupper():
            continue
        if BAD.search(ru) or ru in seen:
            continue
        hits = [d for d, rx in PATTERNS.items() if rx.search(ru)]
        if len(hits) != 1:
            continue
        seen.add(ru)
        candidates[hits[0]].append(row)

selected = []
for domain, rows in candidates.items():
    rows.sort(key=lambda r: hashlib.md5(r["id"].encode()).hexdigest())  # fixed, repeatable order
    selected += [(domain, r) for r in rows[:PER_DOMAIN]]
selected.sort(key=lambda x: (x[0], x[1]["id"]))

with open(OUT, "w", encoding="utf-8", newline="") as fh:
    w = csv.writer(fh)
    w.writerow(["kazparc_id", "kazparc_domain", "domain", "text_ru", "text_kk"])
    for domain, r in selected:
        ru, kk = r["target_lang"].strip(), r["source_lang"].strip()
        w.writerow([r["id"], r["domain"], domain, ru, kk])
print({d: len(v) for d, v in candidates.items()}, "selected", len(selected))
