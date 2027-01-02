import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, type DomainEnum } from "../../shared/api/client";
import { apiUrl } from "../../shared/api/apiUrl";
import { queryKeys } from "../../shared/api/queryKeys";
import {
  Button,
  ChipGroup,
  EmptyState,
  ErrorMessage,
  Pagination,
} from "../../shared/ui";
import { useAuth } from "../auth/AuthContext";
import { TermList } from "./TermList";
import { TermSearch } from "./TermSearch";
import styles from "./DictionaryListPage.module.css";

const DOMAINS: DomainEnum[] = ["it", "medicine", "engineering", "everyday"];

export function DictionaryListPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") || "";
  const domain = searchParams.get("domain") || "";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

  const { data, isLoading, isError, isPlaceholderData, error, refetch } = useQuery({
    queryKey: queryKeys.dictionary.list({
      q: q || undefined,
      domain: domain || undefined,
      page,
    }),
    queryFn: () =>
      api.dictionary.list({
        q: q || undefined,
        domain: domain || undefined,
        page,
      }),
    placeholderData: keepPreviousData,
  });

  function handleSearch(nextQ: string) {
    const next = new URLSearchParams(searchParams);
    if (nextQ) {
      next.set("q", nextQ);
    } else {
      next.delete("q");
    }
    next.delete("page");
    setSearchParams(next, { preventScrollReset: true });
  }

  function handleDomainChange(nextDomain: string) {
    const next = new URLSearchParams(searchParams);
    if (nextDomain) {
      next.set("domain", nextDomain);
    } else {
      next.delete("domain");
    }
    next.delete("page");
    setSearchParams(next, { preventScrollReset: true });
  }

  function handlePageChange(nextPage: number) {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete("page");
    } else {
      next.set("page", String(nextPage));
    }
    setSearchParams(next);
  }

  return (
    <div>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>{t("dictionary.title")}</h1>
          <p className={styles.subtitle}>{t("dictionary.subtitle")}</p>
        </div>
        {user ? (
          <div className={styles.exports}>
            <a href={apiUrl("/api/exports/dataset.csv")}>
              {t("dictionary.exportCsv")}
            </a>
            <a href={apiUrl("/api/exports/dataset.json")}>
              {t("dictionary.exportJson")}
            </a>
          </div>
        ) : null}
      </header>

      <TermSearch q={q} onSearch={handleSearch} />
      <div className={styles.topics}>
        <ChipGroup
          label={t("tasks.filterDomainLabel")}
          options={["", ...DOMAINS].map((value) => ({
            value,
            label: value ? t(`domains.${value}`) : t("dictionary.allTopics"),
          }))}
          value={domain}
          onChange={handleDomainChange}
        />
      </div>

      <p role="status" className={styles.count}>
        {data && !isPlaceholderData ? t("home.searchCount", { total: data.count }) : null}
      </p>

      {isLoading ? <p role="status">{t("app.loading")}</p> : null}

      {isError ? (
        <div>
          <ErrorMessage>
            {error instanceof Error ? error.message : t("app.errorGeneric")}
          </ErrorMessage>
          <Button variant="secondary" onClick={() => void refetch()}>
            {t("app.retry")}
          </Button>
        </div>
      ) : null}

      {!isLoading && !isError && data ? (
        data.results.length === 0 ? (
          <EmptyState
            title={t("dictionary.emptyTitle")}
            description={t("dictionary.emptyDescription")}
            action={
              q || domain ? (
                <Button variant="secondary" onClick={() => setSearchParams({})}>
                  {t("dictionary.reset")}
                </Button>
              ) : null
            }
          />
        ) : (
          <div className={styles.results} aria-busy={isPlaceholderData}>
            <TermList terms={data.results} />
            <Pagination
              page={page}
              hasNext={Boolean(data.next)}
              hasPrevious={Boolean(data.previous)}
              totalCount={data.count}
              onPageChange={handlePageChange}
            />
          </div>
        )
      ) : null}
    </div>
  );
}

