import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { DictionaryTerm } from "../../shared/api/client";
import { DomainMotif, TermLabel, domainColorClass } from "../../shared/ui";
import styles from "./TermList.module.css";

function TermRow({ term, from }: { term: DictionaryTerm; from: string }) {
  const { t } = useTranslation();
  const { recommended, alternatives } = term;
  const others = alternatives.map((variant) => variant.text_kk).join(", ");
  const authors = [
    ...new Set(
      (recommended ? [recommended] : alternatives).map((variant) => variant.public_name)
    ),
  ].join(", ");

  return (
    <li className={styles.row}>
      <span className={`${styles.motif} ${domainColorClass(term.domain)}`}>
        <DomainMotif domain={term.domain} />
      </span>
      <div className={styles.source}>
        <h2 className={styles.termRu} lang="ru">
          <Link to={`/dictionary/${term.id}`} state={{ from }}>
            <TermLabel text={term.text_ru} meaning={term.meaning} />
          </Link>
        </h2>
        {term.definition ? (
          <p className={styles.definition} lang="ru">
            {term.definition}
          </p>
        ) : null}
      </div>
      <div className={styles.translation}>
        {recommended || others ? (
          <p className={styles.termKk} lang="kk">
            {recommended?.text_kk ?? others}
          </p>
        ) : null}
        {recommended && others ? (
          <p className={styles.also}>
            {t("dictionary.alsoLabel")} <strong lang="kk">{others}</strong>
          </p>
        ) : null}
        {recommended ? null : (
          <p className={styles.meta}>{t("dictionary.noRecommended")}</p>
        )}
        <p className={styles.meta}>
          {t(`domains.${term.domain}`, { defaultValue: term.domain })}
          {authors ? ` · ${t("dictionary.authorLabel", { name: authors })}` : null}
        </p>
      </div>
    </li>
  );
}

/** Dictionary rows; each remembers the page it was opened from for the way back. */
export function TermList({ terms }: { terms: DictionaryTerm[] }) {
  const { pathname, search } = useLocation();
  return (
    <ul className={styles.list}>
      {terms.map((term) => (
        <TermRow key={term.id} term={term} from={pathname + search} />
      ))}
    </ul>
  );
}
