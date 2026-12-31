from dataclasses import dataclass
from random import Random

OPTIONS_COUNT = 4


class KindValue:
    RU_TO_KK = "ru_to_kk"
    KK_TO_RU = "kk_to_ru"
    ALL = (RU_TO_KK, KK_TO_RU)


@dataclass(frozen=True)
class PracticeTerm:
    term_id: int
    text_ru: str
    definition: str
    domain: str
    answer_kk: str
    # Every known Kazakh variant, so that a synonym is never offered as a wrong option.
    variants_kk: frozenset[str]
    is_verified: bool

    @property
    def variant_keys(self) -> set[str]:
        return {_key(text) for text in (*self.variants_kk, self.answer_kk)}


def _key(text: str) -> str:
    return " ".join(text.split()).casefold()


def _wrong_options(term: PracticeTerm, terms: list[PracticeTerm], kind: str, rng: Random):
    """Pick wrong options, from the same domain first."""
    others = [other for other in terms if other.term_id != term.term_id]
    rng.shuffle(others)
    others.sort(key=lambda other: other.domain != term.domain)
    to_kk = kind == KindValue.RU_TO_KK
    used = term.variant_keys if to_kk else {_key(term.text_ru)}
    options: list[str] = []
    for other in others:
        # Terms sharing a Kazakh word, or another meaning of the same Russian word,
        # would make both options correct.
        if term.variant_keys & other.variant_keys or _key(term.text_ru) == _key(other.text_ru):
            continue
        text = other.answer_kk if to_kk else other.text_ru
        if _key(text) in used:
            continue
        used.add(_key(text))
        options.append(text)
        if len(options) == OPTIONS_COUNT - 1:
            return options
    return None


def build_question(
    term: PracticeTerm, terms: list[PracticeTerm], *, kind: str, rng: Random
) -> dict | None:
    """Build one question, taking the wrong options from other terms."""
    # "профилактика → профилактика" would give the answer away.
    usable = [other for other in terms if _key(other.answer_kk) != _key(other.text_ru)]
    if term not in usable:
        return None
    wrong = _wrong_options(term, usable, kind, rng)
    if wrong is None:
        return None
    to_kk = kind == KindValue.RU_TO_KK
    answer = term.answer_kk if to_kk else term.text_ru
    options = [answer, *wrong]
    rng.shuffle(options)
    return {
        "term_id": term.term_id,
        "kind": kind,
        "domain": term.domain,
        "prompt": term.text_ru if to_kk else term.answer_kk,
        # The Russian definition would reveal the answer in the kk → ru direction.
        "hint": term.definition if to_kk else "",
        "options": options,
        "correct": options.index(answer),
        "is_verified": term.is_verified,
    }


def build_questions(terms: list[PracticeTerm], *, count: int, rng: Random) -> list[dict]:
    """Build up to `count` questions, alternating the translation direction."""
    questions: list[dict] = []
    for term in rng.sample(terms, len(terms)):
        if len(questions) == count:
            break
        kind = KindValue.ALL[len(questions) % len(KindValue.ALL)]
        question = build_question(term, terms, kind=kind, rng=rng)
        if question is not None:
            questions.append(question)
    return questions


def is_known_variant(term: PracticeTerm, text: str) -> bool:
    return _key(text) in term.variant_keys


def count_correct(questions: list[dict], answers: list[int | None]) -> int:
    return sum(
        answer == question["correct"]
        for question, answer in zip(questions, answers, strict=True)
    )
