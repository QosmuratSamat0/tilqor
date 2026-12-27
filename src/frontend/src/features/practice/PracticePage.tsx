import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  api,
  ApiError,
  type DailyTest,
  type TestQuestion,
  type TestResult,
} from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { errorFeedback } from "../../shared/i18n/feedback";
import { Button, EmptyState, ErrorMessage } from "../../shared/ui";
import { LevelProgress } from "./LevelProgress";
import styles from "./PracticePage.module.css";

export function PracticePage() {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.practice.today,
    queryFn: () => api.practice.today(),
  });

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{t("practice.title")}</h1>
        <p className={styles.subtitle}>{t("practice.subtitle")}</p>
        <LevelProgress earned={data?.result?.score} />
        <p className={styles.subtitle}>{t("practice.pointsRule")}</p>
      </header>

      {isLoading ? <p role="status">{t("app.loading")}</p> : null}

      {isError ? (
        <div>
          <ErrorMessage>
            {error instanceof ApiError
              ? errorFeedback(error, t).message
              : t("app.errorGeneric")}
          </ErrorMessage>
          <Button variant="secondary" onClick={() => void refetch()}>
            {t("app.retry")}
          </Button>
        </div>
      ) : null}

      {data ? <TestContent key={data.id} test={data} /> : null}
    </div>
  );
}

function TestContent({ test }: { test: DailyTest }) {
  const { t } = useTranslation();
  if (test.id === null || test.questions.length === 0) {
    return (
      <EmptyState
        title={t("practice.emptyTitle")}
        description={t("practice.emptyDescription")}
      />
    );
  }
  if (test.result) {
    return <Result questions={test.questions} result={test.result} />;
  }
  return <Quiz testId={test.id} questions={test.questions} />;
}

function QuestionPrompt({ question }: { question: TestQuestion }) {
  const { t } = useTranslation();
  const toKk = question.kind === "ru_to_kk";
  return (
    <>
      <span className={styles.instruction}>
        {toKk ? t("practice.chooseKazakh") : t("practice.chooseRussian")}
      </span>
      <span className={styles.prompt} lang={toKk ? "ru" : "kk"}>
        {question.prompt}
      </span>
    </>
  );
}

function Quiz({ testId, questions }: { testId: number; questions: TestQuestion[] }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(0);
  // undefined: not answered yet; null: "don't know".
  const [answers, setAnswers] = useState<(number | null | undefined)[]>(() =>
    questions.map(() => undefined)
  );
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const question = questions[index];
  const isLast = index === questions.length - 1;
  const chosen = answers[index];

  function choose(value: number | null) {
    setAnswers((previous) =>
      previous.map((answer, position) => (position === index ? value : answer))
    );
  }

  async function finish() {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await api.practice.submit(
        testId,
        answers.map((answer) => answer ?? null)
      );
      // Refresh the level first, so the result never appears next to old points.
      await queryClient.invalidateQueries({ queryKey: queryKeys.practice.progress });
      queryClient.setQueryData<DailyTest>(queryKeys.practice.today, (previous) =>
        previous ? { ...previous, result } : previous
      );
    } catch (err) {
      setSubmitError(
        err instanceof ApiError ? errorFeedback(err, t).message : t("app.errorGeneric")
      );
      setSubmitting(false);
      // Completed in another tab: load the saved result.
      if (err instanceof ApiError && err.code === "test_already_completed") {
        await queryClient.invalidateQueries({ queryKey: queryKeys.practice.today });
      }
    }
  }

  return (
    <section className={styles.card}>
      <p className={styles.progressText} role="status">
        {t("practice.questionNumber", { number: index + 1, total: questions.length })}
      </p>
      <progress
        className={styles.progress}
        value={index + 1}
        max={questions.length}
        aria-label={t("practice.progressLabel")}
      />

      <fieldset key={index} className={styles.fieldset} disabled={submitting}>
        <legend className={styles.legend}>
          <QuestionPrompt question={question} />
        </legend>
        {question.hint ? <p className={styles.hint}>{question.hint}</p> : null}
        {[...question.options, null].map((option, position) => {
          const value = option === null ? null : position;
          return (
            <label
              key={position}
              className={`${styles.option} ${
                chosen === value ? styles.optionChosen : ""
              }`.trim()}
            >
              <input
                type="radio"
                name={`question-${index}`}
                checked={chosen === value}
                onChange={() => choose(value)}
              />
              <span>{option ?? t("practice.dontKnow")}</span>
            </label>
          );
        })}
      </fieldset>

      {submitError ? <ErrorMessage>{submitError}</ErrorMessage> : null}

      <div className={styles.actions}>
        <Button
          variant="secondary"
          disabled={index === 0 || submitting}
          onClick={() => setIndex(index - 1)}
        >
          {t("practice.back")}
        </Button>
        <Button
          disabled={chosen === undefined || submitting}
          onClick={() => (isLast ? void finish() : setIndex(index + 1))}
        >
          {submitting
            ? t("practice.submitting")
            : isLast
              ? t("practice.finish")
              : t("practice.next")}
        </Button>
      </div>
    </section>
  );
}

function Result({
  questions,
  result,
}: {
  questions: TestQuestion[];
  result: TestResult;
}) {
  const { t } = useTranslation();
  return (
    <>
      <section className={styles.card} role="status">
        <h2 className={styles.score}>
          {t("practice.score", { score: result.score, total: result.total })}
        </h2>
        <p className={styles.subtitle}>{t("practice.comeBack")}</p>
      </section>

      <h2 className={styles.reviewTitle}>{t("practice.reviewTitle")}</h2>
      <ol className={styles.reviewList}>
        {questions.map((question, index) => {
          const answer = result.answers[index];
          return (
            <li
              key={index}
              className={`${styles.card} ${
                answer.is_correct ? styles.right : styles.wrong
              }`}
            >
              <QuestionPrompt question={question} />
              <strong>
                {answer.is_correct ? t("practice.correct") : t("practice.incorrect")}
              </strong>
              {!answer.is_correct ? (
                <span>
                  {t("practice.yourAnswer", {
                    answer:
                      answer.chosen === null
                        ? t("practice.dontKnow")
                        : question.options[answer.chosen],
                  })}
                </span>
              ) : null}
              <span>
                {t("practice.rightAnswer", { answer: question.options[answer.correct] })}
              </span>
              {!answer.is_verified ? (
                <span className={styles.hint}>{t("practice.notVerified")}</span>
              ) : (
                <Link to={`/dictionary/${answer.term_id}`}>
                  {t("practice.openTerm")}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <Link to="/tasks">{t("practice.contributeLink")}</Link>
    </>
  );
}
