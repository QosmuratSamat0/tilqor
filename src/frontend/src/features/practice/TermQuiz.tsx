import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  api,
  ApiError,
  type TaskAnswerResult,
  type TestQuestion,
} from "../../shared/api/client";
import { errorFeedback } from "../../shared/i18n/feedback";
import { Button, ErrorMessage } from "../../shared/ui";
import styles from "./PracticePage.module.css";

export interface TermQuizProps {
  taskId: number;
  question: TestQuestion;
  onAnswered: () => void;
}

/** One multiple-choice question about a term; the answer is checked but not stored. */
export function TermQuiz({ taskId, question, onAnswered }: TermQuizProps) {
  const { t } = useTranslation();
  // undefined: not answered yet; null: "don't know".
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [result, setResult] = useState<TaskAnswerResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  async function check() {
    setChecking(true);
    setCheckError(null);
    try {
      setResult(await api.practice.checkTask(taskId, chosen ?? null));
      onAnswered();
    } catch (err) {
      setCheckError(
        err instanceof ApiError ? errorFeedback(err, t).message : t("app.errorGeneric")
      );
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className={`${styles.card} ${styles.termQuiz}`}>
      <fieldset className={styles.fieldset} disabled={checking || result !== null}>
        <legend className={styles.legend}>
          <strong>{t("practice.taskQuizTitle")}</strong>
        </legend>
        {[...question.options, null].map((option) => (
          <label
            key={option ?? "unknown"}
            className={`${styles.option} ${
              chosen === option ? styles.optionChosen : ""
            }`.trim()}
          >
            <input
              type="radio"
              name="term-quiz"
              checked={chosen === option}
              onChange={() => setChosen(option)}
            />
            <span>{option ?? t("practice.dontKnow")}</span>
          </label>
        ))}
      </fieldset>

      {checkError ? <ErrorMessage>{checkError}</ErrorMessage> : null}

      {result ? (
        <div
          role="status"
          className={`${styles.answer} ${result.is_correct ? styles.right : styles.wrong}`}
        >
          <strong>
            {result.is_correct ? t("practice.correct") : t("practice.incorrect")}
          </strong>
          <p className={styles.answerText}>
            {t("practice.rightAnswer", { answer: result.correct_text })}
          </p>
          {!result.is_verified ? (
            <p className={styles.hint}>{t("practice.notVerified")}</p>
          ) : null}
        </div>
      ) : (
        <Button disabled={chosen === undefined || checking} onClick={() => void check()}>
          {t("practice.check")}
        </Button>
      )}
    </section>
  );
}
