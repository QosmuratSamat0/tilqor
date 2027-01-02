import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { BigWord, DomainMotif, TermLabel, domainColorClass } from "../../shared/ui";
import styles from "./DailyShowcase.module.css";

const TOP_WORDS = 5;

/** The living part of the visitors' page; it is left out when there is nothing to show. */
export function DailyShowcase() {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: queryKeys.catalogue.today(),
    queryFn: () => api.catalogue.today(),
  });

  const wotd = data?.word_of_the_day;
  const topWords = data?.top_words.slice(0, TOP_WORDS) ?? [];
  if (!wotd && topWords.length === 0) return null;

  return (
    <section className={styles.daily}>
      {wotd ? (
        <Link
          to={`/dictionary/${wotd.term_id}`}
          className={`${styles.word} ${domainColorClass(wotd.domain)}`}
        >
          <div className={styles.wordTop}>
            <h2 className={styles.label}>{t("home.wordOfTheDayTitle")}</h2>
            <DomainMotif domain={wotd.domain} className={styles.wordMotif} />
          </div>
          <div className={styles.wordBody}>
            <BigWord text={wotd.text_kk} />
            <p className={styles.wordRu} lang="ru">
              <TermLabel text={wotd.text_ru} meaning={wotd.meaning} />
            </p>
            {wotd.definition ? (
              <p className={styles.definition} lang="ru">
                {wotd.definition}
              </p>
            ) : null}
            <p className={styles.author}>
              {t("home.wordOfTheDayAuthor", { author: wotd.public_name })}
            </p>
          </div>
        </Link>
      ) : null}

      {topWords.length > 0 ? (
        <div className={styles.top}>
          <h2 className={styles.topTitle}>{t("home.topWordsTitle")}</h2>
          <ol className={styles.list}>
            {topWords.map((item) => (
              <li key={item.id}>
                <Link to={`/dictionary/${item.term_id}`} className={styles.row}>
                  <span className={`${styles.rowMotif} ${domainColorClass(item.domain)}`}>
                    <DomainMotif domain={item.domain} />
                  </span>
                  <span className={styles.rowText}>
                    <strong className={styles.rowKk} lang="kk">
                      {item.text_kk}
                    </strong>
                    <span className={styles.rowRu} lang="ru">
                      <TermLabel text={item.text_ru} meaning={item.meaning} />
                    </span>
                  </span>
                  <span className={styles.rowAuthor}>{item.public_name}</span>
                </Link>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}
