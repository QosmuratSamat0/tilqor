import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Motif } from "../../shared/ui";
import styles from "./AuthPages.module.css";

/** Sign-in and registration: a brand panel next to the form. */
export function AuthShell({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <div className={styles.shell}>
      <aside className={styles.brand}>
        <Motif name="flower" className={styles.brandMotif} />
        <p className={styles.brandText}>{t("auth.brandText")}</p>
      </aside>
      <section className={styles.panel}>{children}</section>
    </div>
  );
}
