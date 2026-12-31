import { useRef, useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  api,
  ApiError,
  type FieldErrors,
  type TaskDetail,
} from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { errorFeedback, warningText } from "../../shared/i18n/feedback";
import {
  Button,
  ErrorMessage,
  Field,
  StatusBadge,
  TermLabel,
} from "../../shared/ui";
import { TermQuiz } from "../practice/TermQuiz";
import styles from "./ContributePages.module.css";

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <TaskDetailContent key={id} id={id} />;
}

function TaskDetailContent({ id }: { id: string | undefined }) {
  const taskId = Number(id);
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const [textKk, setTextKk] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedOwn, setSubmittedOwn] = useState<TaskDetail["own_contribution"]>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [detailError, setDetailError] = useState<string | null>(null);
  const [quizAnswered, setQuizAnswered] = useState(false);
  const [chosenVersionId, setChosenVersionId] = useState<number | null>(null);
  const [preferenceSubmittingId, setPreferenceSubmittingId] = useState<
    number | null
  >(null);
  const preferenceQueue = useRef(Promise.resolve());
  const preferenceRequest = useRef(0);

  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.tasks.detail(taskId),
    queryFn: () => api.tasks.detail(taskId),
    enabled: Number.isFinite(taskId) && taskId > 0,
  });

  // Without a question (too few terms, or an error) the task works as a plain choice.
  const { data: question, isLoading: questionLoading } = useQuery({
    queryKey: queryKeys.practice.task(taskId),
    queryFn: () => api.practice.taskQuestion(taskId),
    enabled: task?.type === "term",
  });

  async function handleContributionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setDetailError(null);
    setWarnings([]);

    try {
      const response = await api.tasks.submitContribution(taskId, textKk);
      const collectedWarnings = Object.values(response.warnings ?? {}).flat();
      setWarnings(collectedWarnings.map((warning) => warningText(warning, t)));
      const own = {
        id: response.id,
        status: response.version.status,
        latest_version_number: response.version.number,
      };
      setSubmittedOwn(own);
      queryClient.setQueryData<TaskDetail>(queryKeys.tasks.detail(taskId), (previous) =>
        previous ? { ...previous, own_contribution: own } : previous
      );
      setTextKk("");
      await queryClient.invalidateQueries({
        queryKey: queryKeys.tasks.detail(taskId),
      });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.contributions.me,
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const feedback = errorFeedback(err, t);
        setFieldErrors(feedback.fields);
        if (feedback.detail || !Object.keys(feedback.fields).some(
          (field) => field === "text_kk" || field === "task"
        )) setDetailError(feedback.message);
      } else {
        setDetailError(t("app.errorGeneric"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleChooseVariant(versionId: number) {
    const request = ++preferenceRequest.current;
    setPreferenceSubmittingId(versionId);
    setDetailError(null);
    // Keep native radio focus while serializing writes, including rapid arrow-key changes.
    const save = preferenceQueue.current.then(() => api.tasks.setPreference(taskId, versionId));
    preferenceQueue.current = save.then(() => undefined, () => undefined);
    try {
      const pref = await save;
      if (request === preferenceRequest.current) setChosenVersionId(pref.version_id);
    } catch (err) {
      if (request !== preferenceRequest.current) return;
      if (err instanceof ApiError) {
        setDetailError(errorFeedback(err, t).message);
      } else {
        setDetailError(t("app.errorGeneric"));
      }
    } finally {
      if (request === preferenceRequest.current) setPreferenceSubmittingId(null);
    }
  }

  if (isLoading) {
    return <p role="status">{t("app.loading")}</p>;
  }

  if (isError || !task) {
    return (
      <div>
        <ErrorMessage>
          {error instanceof ApiError ? errorFeedback(error, t).message : t("app.errorGeneric")}
        </ErrorMessage>
        <Button variant="secondary" onClick={() => void refetch()}>
          {t("app.retry")}
        </Button>
      </div>
    );
  }

  const isTranslation = task.type === "translation";
  const ownContribution = task.own_contribution ?? submittedOwn;
  const hasSubmittedOwn = ownContribution != null;
  const showQuiz = !isTranslation && !hasSubmittedOwn && Boolean(question);
  // The real variants would give the answer away, so they appear after answering.
  const showTermVariants =
    !isTranslation && !questionLoading && (!showQuiz || quizAnswered);
  const showTranslationVariants =
    isTranslation && (hasSubmittedOwn || task.variants.length > 0);

  return (
    <div>
      <Link to="/tasks" className={styles.backLink}>
        ← {t("tasks.backToList")}
      </Link>

      <section className={styles.detailCard}>
        <div className={styles.badges}>
          <span className={styles.domainBadge}>
            {t(`domains.${task.domain}`, { defaultValue: task.domain })}
          </span>
          <span className={styles.typeBadge}>
            {isTranslation
              ? t("contribute.translationBadge")
              : t("contribute.termBadge")}
          </span>
        </div>

        <div className={styles.sourceBox}>
          <div className={styles.sourceLabel}>
            {t("contribute.sourceTextLabel")}
          </div>
          <h1 className={styles.sourceText}>
            <TermLabel text={task.text_ru} meaning={task.meaning} />
          </h1>
          {task.definition ? (
            <div>
              <strong>{t("contribute.definitionLabel")}:</strong>{" "}
              {task.definition}
            </div>
          ) : null}
        </div>

        {detailError ? <ErrorMessage>{detailError}</ErrorMessage> : null}

        {submittedOwn ? (
          <div className={styles.successBox} role="status">
            {t("contribute.submittedSuccess")}
          </div>
        ) : null}

        {ownContribution ? (
          <p role="status">
            {t("contribute.ownStatus")} <StatusBadge status={ownContribution.status} />{" "}
            <Link to="/my">{t("contribute.myTranslations")}</Link>
          </p>
        ) : null}

        {warnings.length > 0 ? (
          <div className={styles.warningsBox} role="alert">
            <strong>{t("contribute.warningsTitle")}</strong>
            <ul className={styles.warningsList}>
              {warnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {isTranslation ? (
          <>
            {!showTranslationVariants ? (
              <p className={styles.blindNotice}>
                {t("contribute.blindNotice")}
              </p>
            ) : null}

            {!hasSubmittedOwn ? <form
              onSubmit={(e) => void handleContributionSubmit(e)}
              noValidate
            >
              <Field
                multiline
                label={t("contribute.translationInputLabel")}
                placeholder={t("contribute.translationPlaceholder")}
                name="text_kk"
                required
                value={textKk}
                onChange={(e) => setTextKk(e.target.value)}
                error={fieldErrors.text_kk || fieldErrors.task}
              />
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting
                  ? t("contribute.submitting")
                  : t("contribute.submitTranslation")}
              </Button>
            </form> : null}
          </>
        ) : null}
      </section>

      {isTranslation && showTranslationVariants ? (
        <section
          className={styles.variantsSection}
          aria-label={t("contribute.otherVariantsTitle")}
        >
          <h2>{t("contribute.otherVariantsTitle")}</h2>
          {task.variants.length === 0 ? (
            <p>{t("contribute.otherVariantsEmpty")}</p>
          ) : (
            <ul className={styles.variantsList}>
              {task.variants.map((variant) => (
                <li key={variant.id} className={styles.variantItem}>
                  <div>
                    <div className={styles.variantText}>{variant.text_kk}</div>
                    <div className={styles.variantMeta}>
                      <StatusBadge status={variant.status} />
                      <span>
                        {t("contribute.variantAuthor", {
                          name: variant.public_name,
                        })}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {showQuiz && question ? (
        <TermQuiz
          taskId={taskId}
          question={question}
          onAnswered={() => setQuizAnswered(true)}
        />
      ) : null}

      {showTermVariants ? (
        <>
          <section
            className={styles.variantsSection}
            aria-label={t("contribute.termVariantsTitle")}
          >
            <h2>{t("contribute.termVariantsTitle")}</h2>
            <p className={styles.subtitle}>
              {t("contribute.termVariantsHint")}
            </p>
            {task.variants.length === 0 ? (
              <p>{t("contribute.otherVariantsEmpty")}</p>
            ) : (
              <fieldset className={styles.termFieldset} aria-busy={preferenceSubmittingId !== null}>
                <legend>{t("contribute.termChoiceLabel")}</legend>
                <ul className={styles.variantsList}>
                {task.variants.map((variant) => {
                  const isChosen = chosenVersionId === variant.id;
                  return (
                    <li
                      key={variant.id}
                      className={`${styles.variantItem} ${
                        isChosen ? styles.variantSelected : ""
                      }`.trim()}
                    >
                      <div>
                        <label htmlFor={`term-variant-${variant.id}`} className={styles.variantText}>
                          {variant.text_kk}
                        </label>
                        <div className={styles.variantMeta}>
                          <StatusBadge status={variant.status} />
                          <span>
                            {t("contribute.variantAuthor", {
                              name: variant.public_name,
                            })}
                          </span>
                        </div>
                      </div>
                      <div>
                        <input
                          id={`term-variant-${variant.id}`}
                          type="radio"
                          name="term_variant"
                          value={variant.id}
                          checked={isChosen}
                          onChange={() => void handleChooseVariant(variant.id)}
                        />
                        {isChosen ? <span role="status">{t("contribute.chosenVariantBadge")}</span> : null}
                      </div>
                    </li>
                  );
                })}
                </ul>
              </fieldset>
            )}
          </section>

          {!hasSubmittedOwn ? <section className={styles.detailCard}>
            <h2>{t("contribute.suggestOwnTermTitle")}</h2>
            <form
              onSubmit={(e) => void handleContributionSubmit(e)}
              noValidate
            >
              <Field
                label={t("contribute.termInputLabel")}
                placeholder={t("contribute.termPlaceholder")}
                name="text_kk"
                required
                value={textKk}
                onChange={(e) => setTextKk(e.target.value)}
                error={fieldErrors.text_kk || fieldErrors.task}
              />
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting
                  ? t("contribute.submitting")
                  : t("contribute.submitTermButton")}
              </Button>
            </form>
          </section> : null}
        </>
      ) : null}
    </div>
  );
}

