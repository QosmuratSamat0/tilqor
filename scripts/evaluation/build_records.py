"""Build the TIL-25 evaluation records (draft, without reference labels).

Takes licensed ru-kk pairs from data/evaluation/reference_ru_kk.csv, keeps some as they are
and changes the Kazakh side of others on purpose (Russian connector, grammar error, wrong
term). Adds team-written term variants. The reference decisions are NOT made here: they
come from the labeller through the labelling sheet (see merge_labels.py).

Outputs:
    data/evaluation/records_draft.csv   - all records, reference_decision empty
    data/evaluation/labelling_sheet.xlsx - shuffled sheet for the labeller, no error info

Usage (from the repository root):
    python scripts/evaluation/build_records.py
"""

import csv
import hashlib
import random
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
REFERENCE = REPO / "data" / "evaluation" / "reference_ru_kk.csv"
DRAFT = REPO / "data" / "evaluation" / "records_draft.csv"
SHEET = REPO / "data" / "evaluation" / "labelling_sheet.xlsx"
SEED = 20261220
CORRECT_PER_DOMAIN = 19
DOMAINS = ("it", "medicine", "engineering", "everyday")

FIELDS = (
    "id", "type", "domain", "text_ru", "text_kk", "reference_decision", "error_type",
    "is_original", "source_url", "licence", "attribution", "labelled_by", "labelled_at",
)

# Russian connector put in place of the Kazakh one.
RUSSIAN_CONNECTOR = {
    "2559105": "Мен бұны жасамауым керек екенін білдім, но мен бәрібір жасадым.",
    "8877824": "Том кетті, но ол қайтып келеді.",
    "4421509": "Барлық студенттер Ақай мырзаға сенеді, потому что ол ешқашан сөзін бұзбайды.",
    "5357746": "Том қайшыны алып, кесіп алмақшы болды, но оның алты рет қана өлшегені есіне түсті.",
    "MM066960MM": "Әзірше Барселонада небәрі алты «суперблок» бар, но осыған ұқсас жүздеген "
                  "блоктарды салу жоспарланып отыр.",
    "MM072366MM": "Однако жауапты тұлғалар: «Құрылыс құнын қымбаттатпауға тырысамыз», — "
                  "деп сендіріп отыр.",
    "MM017553MM": "Блоктар электр энергиясымен, сумен и жылумен төбелерде орнатылған күн "
                  "батареялары арқылы қамтамасыз етіледі.",
    "MM064024MM": "Әрбір арал жеке электр генераторымен, суды тазарту және тұщыландыру "
                  "жүйесімен и канализациямен жабдықталған.",
    "MM094797MM": "Но әлеуметтік арақашықтық пен медициналық талаптар барынша сақталуы тиіс.",
    "2748546": "Миленаға тағы бірнеше сауықтыру курсын өтуге тура келеді, но дәрігерлер бәрі "
               "жақсы болады деп болжап отыр.",
    "ES009385ES": "Ол әдетте интернет арқылы сауда жасайды, потому что ол дүкенге барып, сауда "
                  "жасауға тым бос емес.",
    "MM078542MM": "Кроме того, кәсіпкерлер онлайн бақылау-кассалық машинасын орнатуға "
                  "міндеттеледі.",
    "ES044747ES": "Бұл Интернеттің дамуының арқасында несиелік карталар или Paypal сияқты онлайн "
                  "төлем жүйелерінің пайда болуы деп ойлаймын.",
    "MM098431MM": "Или әлеуметтік желілерге #АрдагерЕрлігі, #ХабарПомнит хештегтерімен жүктеңіз.",
    "MM064161MM": "Короче, олар ғаламтор арқылы тарап кеткен бейнежазбаға қатысты жарытып ештеңе "
                  "айта қоймады.",
    "GN053712GN": "Жас жігіт ноутбуктан жұмыс істейді и кофеханада бір кесе кофе ішіп отырып "
                  "ұялы телефонмен сөйлеп отыр.",
}

# One grammar error each: wrong case ending, missing possessive, plural after a numeral,
# or wrong person agreement.
GRAMMAR = {
    "5987868": "Жаңа компьютерге сатып алдым.",
    "4714758": "Мен бұл сайтқа өте пайдалы деп таптым.",
    "GN058071GN": "Үстелде үш компьютерлер бар, оның екеуі қосулы.",
    "10871208": "Мен өте ұзын пароль бар.",
    "GN006850GN": "Мысық ноутбуктың пернетақтада отыр.",
    "2536120": "Менің әке дәрігер.",
    "GN034749GN": "Менің дәрігерде баруым керек.",
    "2782372": "Мен бірнеше апта ауруханаға болдым.",
    "3992896": "Томның денсаулықта күрделі мәселелер бар.",
    "8992889": "Сіз ауруханада бара алдыңыз ба?",
    "1520914": "Шешем зауытқа істейді.",
    "1559061": "Жұмысшылар зауытқа бара жатырмын.",
    "GN013912GN": "Қозғалтқыш жақсы істеп тұрмыз.",
    "MM011313MM": "Біз шикізатты Екібастұз электр станциясының күл үйінділерінен алады.",
    "2816532": "Зауыт құрылыс 2011 жылы қолға алынды.",
    "1520147": "Мен Шымкентке тұрамын.",
}

# One key word replaced by a wrong but real Kazakh word.
WRONG_TERM = {
    "GN094847GN": "Сандық кодыңызды енгізіңіз де, «Шығу» дегенді басыңыз.",
    "GN008447GN": "Ер адам үстел басында планшетте теріп отыр.",
    "MM004382MM": "Жеке тұлғалар несие шотын мобильдік қосымша арқылы ашады.",
    "GN022977GN": "Ноутбук пен компьютер тінтуірімен толтырылған ағаш үстел.",
    "1560535": "Қызылша белгілері пайда болған кезде дәрігерге дереу қаралғаны жөн.",
    "2229604": "Көз дәрігеріне бір жасқа толғанға дейін көрсетіңіз.",
    "ES008505ES": "Табысты мейіргер болу үшін шеберлік қажет.",
    "4470177": "Сізде созылмалы ауру бар.",
    "ES013103ES": "Көліктің доңғалағында ақау бар ма?",
    "MM003446MM": "Тұрғындардың ашуын тудырған тағы бір нысан — бөгет.",
    "2748430": "Атырау газ өңдеу зауыты АИ-98 жанармайын өндіре бастады.",
    "1520170": "Мен сәулетшімін.",
    "1564263": "Сәрсенбі аптаның нешінші күні?",
    "1534065": "Құс үйдің есігіне қонды.",
    "5131786": "Жаңа көлігің қалай?",
    "1569232": "Тұздыны көп жеме.",
}

# Team-written term variants (no external source). error_type empty = meant to be correct.
TERMS = [
    ("it", "пароль", "құпиясөз", ""),
    ("it", "клавиатура", "пернетақта", ""),
    ("it", "компьютерная сеть", "компьютерлік желі", ""),
    ("it", "компьютерная мышь", "тышқан", "wrong_term"),
    ("it", "файл", "қалта", "wrong_term"),
    ("it", "сервер", "браузер", "wrong_term"),
    ("medicine", "больница", "аурухана", ""),
    ("medicine", "врач", "дәрігер", ""),
    ("medicine", "лекарство", "дәрі", ""),
    ("medicine", "хирург", "терапевт", "wrong_term"),
    ("medicine", "вакцина", "дәрумен", "wrong_term"),
    ("engineering", "двигатель", "қозғалтқыш", ""),
    ("engineering", "мост", "көпір", ""),
    ("engineering", "колесо", "рөл", "wrong_term"),
    ("engineering", "фундамент", "шатыр", "wrong_term"),
    ("engineering", "насос", "сүзгі", "wrong_term"),
]

CHANGED = {
    "russian_connector": RUSSIAN_CONNECTOR,
    "grammar": GRAMMAR,
    "wrong_term": WRONG_TERM,
}


def stable_key(text):
    return hashlib.md5(text.encode("utf-8")).hexdigest()


def main():
    with REFERENCE.open(encoding="utf-8") as fh:
        pairs = {r["source_id"]: r for r in csv.DictReader(fh)}

    records = []
    used = set()
    for error_type, changes in CHANGED.items():
        for source_id, new_kk in changes.items():
            pair = pairs[source_id]  # KeyError here means the source file changed
            used.add(source_id)
            records.append({
                "type": "translation",
                "domain": pair["domain"],
                "text_ru": pair["text_ru"],
                "text_kk": new_kk,
                "error_type": error_type,
                "is_original": "false",
                "source_url": pair["source_url"],
                "licence": pair["licence"],
                "attribution": pair["attribution"]
                + "; Kazakh text changed by the Tilqor team (deliberate error)",
            })

    for domain in DOMAINS:
        pool = [
            p for p in pairs.values()
            if p["domain"] == domain and p["source_id"] not in used
            and 15 <= len(p["reference_kk"]) <= 140
        ]
        pool.sort(key=lambda p: stable_key(p["source_id"]))
        for pair in pool[:CORRECT_PER_DOMAIN]:
            records.append({
                "type": "translation",
                "domain": domain,
                "text_ru": pair["text_ru"],
                "text_kk": pair["reference_kk"],
                "error_type": "",
                "is_original": "false",
                "source_url": pair["source_url"],
                "licence": pair["licence"],
                "attribution": pair["attribution"],
            })

    for domain, ru, kk, error_type in TERMS:
        records.append({
            "type": "term",
            "domain": domain,
            "text_ru": ru,
            "text_kk": kk,
            "error_type": error_type,
            "is_original": "true",
            "source_url": "",
            "licence": "",
            "attribution": "Tilqor team",
        })

    random.Random(SEED).shuffle(records)
    for number, record in enumerate(records, start=1):
        record["id"] = f"rec-{number:03d}"
        record["reference_decision"] = ""
        record["labelled_by"] = ""
        record["labelled_at"] = ""

    with DRAFT.open("w", encoding="utf-8-sig", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(records)

    write_sheet(records)
    summary = {}
    for r in records:
        key = (r["type"], r["error_type"] or "correct")
        summary[key] = summary.get(key, 0) + 1
    print(len(records), "records:", summary)


def write_sheet(records, path=SHEET):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.worksheet.datavalidation import DataValidation

    wb = Workbook()
    info = wb.active
    info.title = "Инструкция"
    lines = [
        "Разметка пар «русский → казахский» для дипломного проекта Tilqor (SE-2430, AITU)",
        "",
        "В каждой строке русский текст и казахский вариант (перевод предложения или термин).",
        "Нужно оценить казахский вариант и выбрать решение в колонке «Решение»:",
        "  accept — вариант правильный, его можно принять как есть;",
        "  edit — смысл передан верно, но есть ошибка, которую можно исправить "
        "(грамматика, русское слово и т. п.). Впишите исправленный вариант;",
        "  reject — вариант неправильный: другой смысл, не тот термин, не подходит.",
        "",
        "Оценивайте литературную норму казахского языка. Если сомневаетесь, напишите "
        "в комментарии.",
        "Заполните внизу этого листа своё ФИО, должность или квалификацию и дату.",
        "",
        "ФИО:",
        "Квалификация (например, преподаватель казахского языка):",
        "Дата разметки:",
    ]
    for row, text in enumerate(lines, start=1):
        info.cell(row=row, column=1, value=text)
    info["A1"].font = Font(bold=True, size=12)
    info.column_dimensions["A"].width = 110

    ws = wb.create_sheet("Разметка")
    headers = ["ID", "Тип", "Тема", "Русский текст", "Казахский вариант",
               "Решение (accept / edit / reject)", "Исправленный вариант (для edit)",
               "Комментарий"]
    ws.append(headers)
    type_names = {"translation": "перевод", "term": "термин"}
    domain_names = {"it": "IT", "medicine": "медицина", "engineering": "инженерия",
                    "everyday": "быт"}
    for r in records:
        ws.append([r["id"], type_names[r["type"]], domain_names[r["domain"]],
                   r["text_ru"], r["text_kk"], "", "", ""])
    for cell in ws[1]:
        cell.font = Font(bold=True)
        cell.fill = PatternFill("solid", fgColor="DDEBF7")
    widths = [10, 10, 12, 55, 55, 18, 45, 30]
    for col, width in zip("ABCDEFGH", widths, strict=True):
        ws.column_dimensions[col].width = width
    for row in ws.iter_rows(min_row=2):
        for cell in row:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
    ws.freeze_panes = "A2"
    dv = DataValidation(type="list", formula1='"accept,edit,reject"', allow_blank=True)
    ws.add_data_validation(dv)
    dv.add(f"F2:F{len(records) + 1}")
    wb.save(path)


if __name__ == "__main__":
    main()
