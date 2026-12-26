import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, type DomainEnum } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import { useAuth } from "../auth/AuthContext";
import { DailyShowcase } from "../daily/DailyShowcase";
import { LevelProgress } from "../practice/LevelProgress";
import styles from "./HomePage.module.css";

const DOMAINS: DomainEnum[] = ["it", "medicine", "engineering", "everyday"];

export function HomePage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: test } = useQuery({
    queryKey: queryKeys.practice.today,
    queryFn: () => api.practice.today(),
    enabled: Boolean(user),
  });
  const result = test?.result;

  return (
    <div>
      <section className={styles.hero}>
        <div>
          <h1 className={styles.heroTitle}>{t("home.heroTitle")}</h1>
          <p className={styles.heroSubtitle}>{t("home.heroSubtitle")}</p>
          <div className={styles.ctaGroup}>
            <Link
              to="/practice"
              className={`${styles.ctaLink} ${styles.ctaPrimary}`}
            >
              {t("home.startTestCta")}
            </Link>
            <Link
              to="/tasks"
              className={`${styles.ctaLink} ${styles.ctaSecondary}`}
            >
              {t("home.browseTasksCta")}
            </Link>
            <Link
              to="/dictionary"
              className={`${styles.ctaLink} ${styles.ctaSecondary}`}
            >
              {t("home.openDictionaryCta")}
            </Link>
          </div>
        </div>

        <aside className={styles.goalCard} aria-label={t("home.dailyGoalTitle")}>
          <h2 className={styles.goalTitle}>{t("home.dailyGoalTitle")}</h2>
          {!user ? (
            <p>{t("home.dailyGoalAnonHint")}</p>
          ) : result ? (
            <p>
              {t("home.dailyGoalProgress", {
                score: result.score,
                total: result.total,
              })}
            </p>
          ) : (
            <p>{t("home.dailyGoalPending")}</p>
          )}
          {user ? <LevelProgress /> : null}
          <div>
            <Link to="/practice">
              {result ? t("home.dailyGoalReview") : t("home.dailyGoalAction")}
            </Link>
          </div>
        </aside>
      </section>

      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t("home.domainsTitle")}</h2>
        <div className={styles.domainsGrid}>
          {DOMAINS.map((domain) => (
            <Link
              key={domain}
              to={`/tasks?domain=${domain}`}
              className={styles.domainCard}
            >
              <span className={styles.domainName}>{t(`domains.${domain}`)}</span>
              <span className={styles.domainAction}>
                {t("home.domainCardAction")} →
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className={styles.section}>
        <DailyShowcase />
      </section>
    </div>
  );
}
