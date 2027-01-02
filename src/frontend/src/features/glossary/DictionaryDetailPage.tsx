import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import {
  BigWord,
  Button,
  DomainMotif,
  ErrorMessage,
  StatusBadge,
  TermLabel,
  domainColorClass,
} from "../../shared/ui";
import styles from "./DictionaryDetailPage.module.css";

export function DictionaryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const termId = Number(id);
  const { t } = useTranslation();
  const from = (useLocation().state as { from?: string } | null)?.from;

  // The way back keeps the search or the topic the term was opened from.
  const backLink = (
    <Link to={from ?? "/dictionary"} className={styles.back}>
      ← {from?.startsWith("/?") ? t("dictionary.backToResults") : t("dictionary.backToDictionary")}
    </Link>
  );

  const {
    data: term,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.dictionary.detail(termId),
    queryFn: () => api.dictionary.detail(termId),
    enabled: Number.isFinite(termId) && termId > 0,
  });

  if (isLoading) {
    return <p role="status">{t("app.loading")}</p>;
  }

  if (isError || !term) {
    return (
      <div>
        {backLink}
        <ErrorMessage>
          {error instanceof Error ? error.message : t("app.errorGeneric")}
        </ErrorMessage>
        <Button variant="secondary" onClick={() => void refetch()}>
          {t("app.retry")}
        </Button>
      </div>
    );
  }

  const pendingVariants = Array.isArray(term.pending) ? term.pending : [];

  return (
    <article>
      {backLink}

      <div className={`${styles.panel} ${domainColorClass(term.domain)}`}>
        <div className={styles.top}>
          <div className={styles.source}>
            <p className={styles.domain}>
              {t(`domains.${term.domain}`, { defaultValue: term.domain })}
            </p>
            <h1 className={styles.termRu} lang="ru">
              <TermLabel text={term.text_ru} meaning={term.meaning} />
            </h1>
            {term.definition ? (
              <p className={styles.definition} lang="ru">
                {term.definition}
              </p>
            ) : null}
          </div>
          <DomainMotif domain={term.domain} className={styles.motif} />
        </div>

        <section aria-label={t("dictionary.recommendedLabel")}>
          {term.recommended ? (
            <>
              <h2 className={styles.label}>{t("dictionary.recommendedLabel")}</h2>
              <BigWord text={term.recommended.text_kk} />
              {term.recommended.reason ? (
                <p className={styles.note}>
                  <strong>{t("dictionary.reasonLabel")}</strong> {term.recommended.reason}
                </p>
              ) : null}
              <p className={styles.note}>
                {t("dictionary.authorLabel", { name: term.recommended.public_name })}
              </p>
            </>
          ) : (
            <>
              {/* Until a winner is chosen, the accepted variants are the answer. */}
              {term.alternatives.map((alt) => (
                <div key={alt.id} className={styles.accepted}>
                  <BigWord text={alt.text_kk} />
                  <p className={styles.author}>
                    {t("dictionary.authorLabel", { name: alt.public_name })}
                  </p>
                </div>
              ))}
              <p className={styles.waiting}>{t("dictionary.noRecommended")}</p>
            </>
          )}
        </section>
      </div>

      {term.recommended ? (
        <section className={styles.section} aria-label={t("dictionary.alternativesLabel")}>
          <h2 className={styles.sectionTitle}>{t("dictionary.alternativesLabel")}</h2>
          {term.alternatives.length === 0 ? (
            <p className={styles.meta}>{t("dictionary.alternativesEmpty")}</p>
          ) : (
            <ul className={styles.list}>
              {term.alternatives.map((alt) => (
                <li key={alt.id} className={styles.variant}>
                  <span className={styles.variantKk} lang="kk">
                    {alt.text_kk}
                  </span>
                  <span className={styles.meta}>
                    {t("dictionary.authorLabel", { name: alt.public_name })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {term.pending !== undefined ? (
        <section className={styles.section} aria-label={t("dictionary.pendingSectionTitle")}>
          <h2 className={styles.sectionTitle}>{t("dictionary.pendingSectionTitle")}</h2>
          <p className={styles.meta}>{t("dictionary.pendingSectionNotice")}</p>
          {pendingVariants.length === 0 ? (
            <p className={styles.meta}>{t("dictionary.pendingEmpty")}</p>
          ) : (
            <ul className={styles.list}>
              {pendingVariants.map((item) => (
                <li key={item.id} className={styles.variant}>
                  <span className={styles.variantKk} lang="kk">
                    {item.text_kk}
                  </span>
                  <span className={styles.meta}>
                    <StatusBadge status={item.status} />{" "}
                    {t("dictionary.authorLabel", { name: item.public_name })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <div className={styles.links}>
        <Link to={`/tasks?domain=${term.domain}`} className={styles.tasks}>
          {t("dictionary.topicTasks")}
        </Link>
        {term.source ? (
          <span className={styles.meta}>
            {t("dictionary.sourceLabel", { source: term.source })}
          </span>
        ) : null}
      </div>
    </article>
  );
}
