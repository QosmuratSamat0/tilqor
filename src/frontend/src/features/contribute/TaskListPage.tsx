import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, type DomainEnum, type Task } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import {
  Button,
  ChipGroup,
  DomainMotif,
  EmptyState,
  ErrorMessage,
  Ornament,
  ORNAMENT_PARTS,
  Pagination,
  StatusBadge,
  TermLabel,
  domainColorClass,
} from "../../shared/ui";
import { countTodayContributions } from "../today/dailyProgress";
import { useOwnContributions } from "../today/queries";
import styles from "./ContributePages.module.css";

const DOMAINS: DomainEnum[] = ["it", "medicine", "engineering", "everyday"];
const TYPES: Task["type"][] = ["term", "translation"];

/** Today's ornament, with the same count as on «Сегодня». */
function DayStrip() {
  const { t } = useTranslation();
  const { data, isPending, isError } = useOwnContributions();

  if (!data || isError) {
    return (
      <section className={styles.dayStrip}>
        <p role="status">{isPending ? t("app.loading") : t("today.ornamentError")}</p>
      </section>
    );
  }

  const done = Math.min(countTodayContributions(data), ORNAMENT_PARTS);
  return (
    <section className={styles.dayStrip}>
      <Ornament parts={done} className={styles.dayOrnament} />
      <p>
        <strong>{t("tasks.dayCount", { done, total: ORNAMENT_PARTS })}</strong>
        <br />
        {done < ORNAMENT_PARTS ? t("tasks.dayHint") : t("tasks.dayDone")}
      </p>
    </section>
  );
}

export function TaskListPage() {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();

  const domain = searchParams.get("domain") || "";
  const type = searchParams.get("type") || "";
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.tasks.list({
      domain: domain || undefined,
      type: type || undefined,
      page,
    }),
    queryFn: () =>
      api.tasks.list({
        domain: domain || undefined,
        type: type || undefined,
        page,
      }),
  });

  // Own submissions only mark tasks as done; the list stays usable if they fail to load.
  const { data: ownContributions } = useOwnContributions();
  const ownStatusByTask = new Map(
    (ownContributions ?? []).map((own) => [
      own.task_id,
      own.versions[own.versions.length - 1]?.status,
    ])
  );

  function updateFilter(key: "domain" | "type", value: string) {
    if (value === (key === "domain" ? domain : type)) return;
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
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

  function clearFilters() {
    const next = new URLSearchParams(searchParams);
    for (const key of ["domain", "type", "page"]) next.delete(key);
    setSearchParams(next);
  }

  const domainOptions = [
    { value: "", label: t("topics.all") },
    ...DOMAINS.map((value) => ({ value: value as string, label: t(`topics.${value}`) })),
  ];

  const typeOptions = [
    { value: "", label: t("tasks.type.all") },
    ...TYPES.map((value) => ({ value: value as string, label: t(`tasks.type.${value}`) })),
  ];

  return (
    <div>
      <header className={styles.header}>
        <h1 className={styles.title}>{t("tasks.title")}</h1>
      </header>

      <DayStrip />

      <div className={styles.filters}>
        <ChipGroup
          label={t("topics.label")}
          options={domainOptions}
          value={domain}
          onChange={(value) => updateFilter("domain", value)}
        />
        <ChipGroup
          label={t("tasks.filterTypeLabel")}
          options={typeOptions}
          value={type}
          onChange={(value) => updateFilter("type", value)}
        />
      </div>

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
            title={t("tasks.emptyTitle")}
            description={t("tasks.emptyDescription")}
            action={<Button onClick={clearFilters}>{t("tasks.showAll")}</Button>}
          />
        ) : (
          <>
            <ul className={styles.taskList}>
              {data.results.map((task) => {
                const ownStatus = ownStatusByTask.get(task.id);
                return (
                  <li key={task.id}>
                    <Link to={`/tasks/${task.id}`} className={styles.taskRow}>
                      <span
                        className={`${styles.swatch} ${domainColorClass(task.domain)}`}
                      >
                        <DomainMotif domain={task.domain} />
                      </span>
                      <span className={styles.taskInfo}>
                        <span className={styles.taskText} lang="ru">
                          <TermLabel text={task.text_ru} meaning={task.meaning} />
                        </span>
                        {task.definition ? (
                          <span className={styles.taskDef} lang="ru">
                            {task.definition}
                          </span>
                        ) : null}
                        <span className={styles.taskDef}>
                          {t(`topics.${task.domain}`, { defaultValue: task.domain })}
                        </span>
                        {ownStatus ? (
                          <span className={styles.taskOwnStatus}>
                            {t("contribute.ownStatus")} <StatusBadge status={ownStatus} />
                          </span>
                        ) : null}
                      </span>
                      <span className={styles.taskType}>
                        {t(`tasks.type.${task.type}`, { defaultValue: task.type })}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <Pagination
              page={page}
              hasNext={Boolean(data.next)}
              hasPrevious={Boolean(data.previous)}
              totalCount={data.count}
              onPageChange={handlePageChange}
            />
          </>
        )
      ) : null}
    </div>
  );
}

