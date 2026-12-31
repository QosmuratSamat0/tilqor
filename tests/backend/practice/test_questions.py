"""Daily test: building questions and scoring (pure logic)."""

from random import Random

from apps.practice.domain import KindValue, PracticeTerm, build_questions, count_correct


def _term(number, *, ru=None, kk=None, variants=(), domain="it"):
    answer = kk or f"нұсқа {number}"
    return PracticeTerm(
        term_id=number,
        text_ru=ru or f"термин {number}",
        definition=f"определение {number}",
        domain=domain,
        answer_kk=answer,
        variants_kk=frozenset({answer, *variants}),
        is_verified=True,
    )


def test_questions_have_four_distinct_options_and_one_correct_answer():
    terms = [_term(number) for number in range(1, 16)]
    by_id = {term.term_id: term for term in terms}

    questions = build_questions(terms, count=10, rng=Random(1))

    assert len(questions) == 10
    assert len({question["term_id"] for question in questions}) == 10
    assert {question["kind"] for question in questions} == set(KindValue.ALL)
    for question in questions:
        term = by_id[question["term_id"]]
        assert len(set(question["options"])) == 4
        right = question["options"][question["correct"]]
        if question["kind"] == KindValue.RU_TO_KK:
            assert (question["prompt"], right) == (term.text_ru, term.answer_kk)
            assert question["hint"] == term.definition
        else:
            assert (question["prompt"], right) == (term.answer_kk, term.text_ru)
            assert question["hint"] == ""


def test_synonyms_and_shared_words_are_never_wrong_options():
    terms = [
        _term(1, ru="договор", kk="шарт", variants=["келісімшарт"]),
        _term(2, ru="условие", kk="Шарт"),
        _term(3, ru="контракт", kk="келісімшарт"),
        *[_term(number) for number in range(4, 8)],
    ]
    for seed in range(30):
        for question in build_questions(terms, count=7, rng=Random(seed)):
            if question["term_id"] != 1:
                continue
            wrong = set(question["options"]) - {question["options"][question["correct"]]}
            assert not wrong & {"Шарт", "келісімшарт", "условие", "контракт"}


def test_another_meaning_of_the_same_word_is_never_a_wrong_option():
    terms = [
        _term(1, ru="лук", kk="пияз"),
        _term(2, ru="лук", kk="садақ"),
        *[_term(number) for number in range(3, 8)],
    ]
    for seed in range(30):
        for question in build_questions(terms, count=7, rng=Random(seed)):
            if question["term_id"] in (1, 2):
                assert not {"пияз", "садақ"} <= set(question["options"])


def test_wrong_options_prefer_the_same_domain():
    terms = [_term(number) for number in range(1, 5)]
    terms += [_term(number, domain="medicine") for number in range(5, 9)]
    it_texts = {text for term in terms[:4] for text in (term.text_ru, term.answer_kk)}
    for question in build_questions(terms, count=8, rng=Random(3)):
        if question["domain"] == "it":
            assert set(question["options"]) <= it_texts


def test_no_questions_without_enough_terms_or_when_answer_equals_prompt():
    assert build_questions([_term(1), _term(2), _term(3)], count=10, rng=Random(1)) == []
    terms = [_term(1, ru="Инфекция", kk="инфекция"), *[_term(n) for n in range(2, 6)]]
    questions = build_questions(terms, count=10, rng=Random(1))
    assert {question["term_id"] for question in questions} == {2, 3, 4, 5}


def test_count_correct_treats_unknown_as_wrong():
    questions = [{"correct": 0}, {"correct": 2}, {"correct": 0}]
    assert count_correct(questions, [0, 1, None]) == 1
