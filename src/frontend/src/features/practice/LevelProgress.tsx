import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api } from "../../shared/api/client";
import { queryKeys } from "../../shared/api/queryKeys";
import styles from "./LevelProgress.module.css";

export interface LevelProgressProps {
  /** Points earned in the test just shown; used to announce a new level. */
  earned?: number;
}

export function LevelProgress({ earned = 0 }: LevelProgressProps) {
  const { t } = useTranslation();
  const { data } = useQuery({
    queryKey: queryKeys.practice.progress,
    queryFn: () => api.practice.progress(),
  });
  // The level is an extra: the page stays usable while it loads or if it fails.
  if (!data) return null;

  // Fewer points inside the level than just earned: this test crossed the threshold.
  const isNewLevel = data.level > 1 && data.level_points < earned;

  return (
    <div className={styles.level}>
      {isNewLevel ? (
        <strong className={styles.newLevel} role="status">
          {t("practice.newLevel", { level: data.level })}
        </strong>
      ) : null}
      <div className={styles.row}>
        <strong>{t("practice.level", { level: data.level })}</strong>
        <span>
          {t("practice.levelPoints", {
            points: data.level_points,
            size: data.level_size,
          })}
        </span>
      </div>
      <progress
        className={styles.bar}
        value={data.level_points}
        max={data.level_size}
        aria-label={t("practice.levelProgressLabel")}
      />
      <span className={styles.hint}>
        {t("practice.pointsToNext", {
          left: data.level_size - data.level_points,
          next: data.level + 1,
        })}
      </span>
    </div>
  );
}
