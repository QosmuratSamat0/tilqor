import { useTranslation } from "react-i18next";
import { setAppTheme, useTheme } from "../shared/theme";
import { ChipGroup } from "../shared/ui";
import styles from "./Layout.module.css";

export function ThemeSwitch() {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <ChipGroup
      label={t("app.themeLabel")}
      options={[
        { value: "light", label: t("app.themeLight") },
        { value: "dark", label: t("app.themeDark") },
      ]}
      value={theme}
      onChange={setAppTheme}
    />
  );
}

/** One icon button for the visitor bar: it shows the theme it switches to. */
export function CompactThemeSwitch() {
  const { t } = useTranslation();
  const next = useTheme() === "dark" ? "light" : "dark";
  const label = next === "dark" ? t("app.themeToDark") : t("app.themeToLight");
  return (
    <button
      type="button"
      className={styles.themeButton}
      aria-label={label}
      title={label}
      onClick={() => setAppTheme(next)}
    >
      <svg viewBox="0 0 24 24" className={styles.navIcon} aria-hidden="true">
        {next === "dark" ? (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
    </button>
  );
}
