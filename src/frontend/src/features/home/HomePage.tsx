import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { Button, EmptyState, ErrorMessage } from "../../shared/ui";
import { TermList } from "../glossary/TermList";
import { TermSearch } from "../glossary/TermSearch";
import { Landing } from "./Landing";
import styles from "./HomePage.module.css";

const SHOWN_RESULTS = 5;

function SearchResults({ q }: { q: string }) {
  const { t } = useTranslation();
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.dictionary.list({ q, domain: undefined, page: 1 }),
    queryFn: () => api.dictionary.list({ q, page: 1 }),
  });

  if (isLoading) return <p role="status">{t("app.loading")}</p>;

  if (isError || !data) {
    return (
      <div>
        <ErrorMessage>
          {error instanceof Error ? error.message : t("app.errorGeneric")}
        </ErrorMessage>
        <Button variant="secondary" size="small" onClick={() => void refetch()}>
          {t("app.retry")}
        </Button>
      </div>
    );
  }

  if (data.results.length === 0) {
    return (
      <EmptyState
        title={t("dictionary.emptyTitle")}
        description={t("home.searchEmpty", { query: q })}
        action={<Link to="/dictionary">{t("home.openDictionary")}</Link>}
      />
    );
  }

  return (
    <>
      <p role="status" className={styles.count}>
        {t("home.searchCount", { total: data.count })}
      </p>
      <TermList terms={data.results.slice(0, SHOWN_RESULTS)} />
      {data.count > SHOWN_RESULTS ? (
        <Link
          to={`/dictionary?q=${encodeURIComponent(q)}`}
          className={styles.allResults}
        >
          {t("home.searchAll", { total: data.count })}
        </Link>
      ) : null}
    </>
  );
}

/** The home page for visitors; signed-in users see «Сегодня» instead. */
export function HomePage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = (searchParams.get("q") ?? "").trim();

  // The carpet and the results are different pages to React: the search is built anew,
  // so the focus returns to the same control after a search.
  const searched = useRef<"input" | "button" | null>(null);
  useEffect(() => {
    if (!searched.current) return;
    document
      .querySelector<HTMLElement>(`form[role="search"] ${searched.current}`)
      ?.focus({ preventScroll: true });
    searched.current = null;
  }, [q]);

  function handleSearch(next: string) {
    if (next === q) return;
    searched.current = document.activeElement?.tagName === "BUTTON" ? "button" : "input";
    setSearchParams(next ? { q: next } : {});
  }

  const search = (
    <>
      <h1 className={styles.title}>{t("home.searchTitle")}</h1>
      <p className={styles.subtitle}>{t("home.searchSubtitle")}</p>
      <TermSearch q={q} onSearch={handleSearch} />
    </>
  );

  if (!q) return <Landing>{search}</Landing>;

  return (
    <section className={styles.search}>
      {search}
      <SearchResults q={q} />
    </section>
  );
}
