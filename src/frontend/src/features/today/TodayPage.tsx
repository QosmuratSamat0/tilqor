import { useState, type ReactNode } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, type ConnectorHint, type DomainEnum } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import {
  Button,
  ChipGroup,
  DomainMotif,
  ErrorMessage,
  Motif,
  Ornament,
  ORNAMENT_PARTS,
  TermLabel,
  domainColorClass,
} from "../../shared/ui";
import { useAuth } from "../auth/AuthContext";
import { canReview } from "../auth/roles";
import {
  countTodayContributions,
  countToEdit,
  formatQueueCount,
} from "./dailyProgress";
import { useOwnContributions, useReviewQueue } from "./queries";
import styles from "./TodayPage.module.css";

const DOMAINS: DomainEnum[] = ["it", "medicine", "engineering", "everyday"];

export function TodayPage() {
  const { t } = useTranslation();
  return (
    <div className={styles.felt}>
      <OrnamentBlock />
      <WordBlock />
      <WaitingBlock />
      <ConnectorBlock />
      <h2 className={styles.topicsTitle}>{t("today.topicsTitle")}</h2>
      <TopicsBlock />
    </div>
  );
}

function Loading() {
  const { t } = useTranslation();
  return <p role="status">{t("app.loading")}</p>;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className={styles.loadError}>
      <ErrorMessage>{message}</ErrorMessage>
      <Button variant="secondary" size="small" onClick={onRetry}>
        {t("app.retry")}
      </Button>
    </div>
  );
}

function OrnamentBlock() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { data, isPending, isError, refetch } = useOwnContributions();
  const done = data ? Math.min(countTodayContributions(data), ORNAMENT_PARTS) : 0;
  const isFull = done === ORNAMENT_PARTS;

  return (
    <section className={`${styles.patch} ${styles.day}`}>
      {data && !isError ? <Ornament parts={done} /> : <Motif name="flower" className={styles.placeholder} />}
      <div className={styles.dayText}>
        <h1 className={styles.greeting}>
          {t("today.greeting", { name: user?.display_name || user?.username })}
        </h1>
        {isPending ? (
          <Loading />
        ) : isError ? (
          <LoadError
            message={t("today.ornamentError")}
            onRetry={() => void refetch()}
          />
        ) : (
          <>
            <p className={styles.lead}>
              {isFull
                ? t("today.ornamentDone")
                : t("today.ornamentProgress", { done, total: ORNAMENT_PARTS })}
            </p>
            <Link to={isFull ? "/my" : "/tasks"} className={styles.whiteButton}>
              {isFull
                ? t("today.showResult")
                : done > 0
                  ? t("today.continue")
                  : t("today.start")}
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

function useCatalogue() {
  return useQuery({
    queryKey: queryKeys.catalogue.today(),
    queryFn: () => api.catalogue.today(),
  });
}

function WordBlock() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useCatalogue();
  const word = data?.word_of_the_day;

  return (
    <section className={`${styles.patch} ${styles.word}`}>
      <Motif name="shanyrak" className={styles.background} />
      <h2 className={styles.smallTitle}>{t("home.wordOfTheDayTitle")}</h2>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <LoadError message={t("today.wordError")} onRetry={() => void refetch()} />
      ) : word ? (
        <>
          <p className={styles.wordKk} lang="kk">
            {word.text_kk}
          </p>
          <p className={styles.wordRu} lang="ru">
            <TermLabel text={word.text_ru} meaning={word.meaning} />
          </p>
          <Link to={`/dictionary/${word.term_id}`} className={styles.darkButton}>
            {t("today.openWord")}
          </Link>
        </>
      ) : (
        <p>{t("home.wordOfTheDayEmpty")}</p>
      )}
    </section>
  );
}

function WaitingRow({
  to,
  badge,
  title,
  note,
}: {
  to: string;
  badge: ReactNode;
  title: string;
  note: string;
}) {
  return (
    <li>
      <Link to={to} className={styles.waitingRow}>
        <span className={styles.waitingBadge}>{badge}</span>
        <span>
          <strong>{title}</strong>
          <br />
          <span className={styles.muted}>{note}</span>
        </span>
      </Link>
    </li>
  );
}

function WaitingBlock() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const isReviewer = canReview(user);
  const contributions = useOwnContributions();
  const queue = useReviewQueue();
  const practice = useQuery({
    queryKey: queryKeys.practice.today,
    queryFn: () => api.practice.today(),
  });

  const requests = [contributions, ...(isReviewer ? [queue] : []), practice];
  const failed = requests.filter((request) => request.isError);
  const isLoading = requests.some((request) => request.isPending);

  const toEdit = contributions.data ? countToEdit(contributions.data) : 0;
  const toReview = isReviewer && queue.data ? queue.data.length : 0;
  const test = practice.data?.id != null ? practice.data : null;
  const hasTest = Boolean(test && !test.result && test.questions.length > 0);
  const nothingWaits =
    !isLoading && failed.length === 0 && !toEdit && !toReview && !hasTest;

  return (
    <section className={`${styles.patch} ${styles.waiting}`}>
      <h2>{t("today.waitingTitle")}</h2>
      <ul className={styles.waitingList}>
        {toEdit > 0 ? (
          <WaitingRow
            to="/my"
            badge={toEdit}
            title={t("today.editTitle")}
            note={t("today.editNote")}
          />
        ) : null}
        {toReview > 0 ? (
          <WaitingRow
            to="/review"
            badge={formatQueueCount(toReview)}
            title={t("today.reviewTitle")}
            note={t("today.reviewNote")}
          />
        ) : null}
        {hasTest && test ? (
          <WaitingRow
            to="/practice"
            badge={test.questions.length}
            title={t("practice.title")}
            note={t("today.testNote")}
          />
        ) : null}
        {test?.result ? (
          <WaitingRow
            to="/practice"
            badge={<span aria-hidden="true">✓</span>}
            title={t("today.testDone", {
              score: test.result.score,
              total: test.result.total,
            })}
            note={t("today.testReview")}
          />
        ) : null}
      </ul>
      {isLoading ? <Loading /> : null}
      {failed.length > 0 ? (
        <LoadError
          message={t("today.waitingError")}
          onRetry={() => failed.forEach((request) => void request.refetch())}
        />
      ) : null}
      {nothingWaits ? (
        <div className={styles.nothing}>
          <p>{t("today.nothingWaits")}</p>
          <Link to="/tasks" className={styles.redButton}>
            {t("today.toTasks")}
          </Link>
        </div>
      ) : null}
    </section>
  );
}

function ConnectorBlock() {
  const { t } = useTranslation();
  const { data, isPending, isError, refetch } = useCatalogue();
  const hints = data?.connector_hints ?? [];

  return (
    <section className={`${styles.patch} ${styles.connectors}`}>
      <h2>{t("today.connectorsTitle")}</h2>
      {isPending ? (
        <Loading />
      ) : isError ? (
        <LoadError
          message={t("today.connectorsError")}
          onRetry={() => void refetch()}
        />
      ) : hints.length > 0 ? (
        <Connectors hints={hints} />
      ) : (
        <p>{t("home.connectorHintsEmpty")}</p>
      )}
    </section>
  );
}

function Connectors({ hints }: { hints: ConnectorHint[] }) {
  const { t } = useTranslation();
  const [chosenId, setChosenId] = useState(hints[0].id);
  // The list can change after a refetch, so the chosen connector may be gone.
  const hint = hints.find((item) => item.id === chosenId) ?? hints[0];

  return (
    <>
      <ChipGroup
        label={t("today.connectorsLabel")}
        options={hints.map((item) => ({
          value: item.id,
          label: item.text_ru,
          lang: "ru",
        }))}
        value={hint.id}
        onChange={setChosenId}
      />
      <div aria-live="polite">
        <p className={styles.say} lang="kk">
          <b key={hint.id}>{hint.text_kk}</b>
        </p>
        {hint.example_kk ? (
          <p className={styles.example} lang="kk">
            {hint.example_kk}
          </p>
        ) : null}
        {hint.example_ru ? (
          <p className={styles.exampleRu} lang="ru">
            {hint.example_ru}
          </p>
        ) : null}
      </div>
    </>
  );
}

function TopicsBlock() {
  const { t } = useTranslation();
  // The same query as the first page of the filtered task list.
  const topics = useQueries({
    queries: DOMAINS.map((domain) => ({
      queryKey: queryKeys.tasks.list({ domain, page: 1 }),
      queryFn: () => api.tasks.list({ domain, page: 1 }),
    })),
  });
  const failed = topics.filter((topic) => topic.isError);

  return (
    <>
      {DOMAINS.map((domain, index) => {
        const { data, isPending } = topics[index];
        return (
          <Link
            key={domain}
            to={`/tasks?domain=${domain}`}
            className={`${styles.patch} ${styles.topic} ${domainColorClass(domain)}`}
          >
            <DomainMotif domain={domain} className={styles.topicMotif} />
            <span>{t(`topics.${domain}`)}</span>
            <small>
              {isPending
                ? t("app.loading")
                : !data
                  ? t("today.topicNoCount")
                  : data.count > 0
                    ? t("today.topicTasks", { value: data.count })
                    : t("today.topicEmpty")}
            </small>
          </Link>
        );
      })}
      {failed.length > 0 ? (
        <div className={styles.fullWidth}>
          <LoadError
            message={t("today.topicsError")}
            onRetry={() => failed.forEach((topic) => void topic.refetch())}
          />
        </div>
      ) : null}
    </>
  );
}
