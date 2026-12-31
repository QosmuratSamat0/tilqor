import { useTranslation } from "react-i18next";
import { setAppLanguage, type SupportedLanguage } from "../shared/i18n";
import { ChipGroup } from "../shared/ui";
import styles from "./Layout.module.css";

const LANGUAGES: SupportedLanguage[] = ["kk", "ru"];

function useLanguage(): SupportedLanguage {
  const { i18n } = useTranslation();
  return i18n.language === "kk" ? "kk" : "ru";
}

export function LanguageSwitch() {
  const { t } = useTranslation();
  const current = useLanguage();
  return (
    <ChipGroup
      label={t("app.languageLabel")}
      options={[
        { value: "kk", label: t("app.langKkFull"), lang: "kk" },
        { value: "ru", label: t("app.langRuFull"), lang: "ru" },
      ]}
      value={current}
      onChange={setAppLanguage}
    />
  );
}

/** The short switch for visitors, small enough for the top bar on a phone. */
export function CompactLanguageSwitch() {
  const { t } = useTranslation();
  const current = useLanguage();
  return (
    <div className={styles.langGroup} role="group" aria-label={t("app.languageLabel")}>
      {LANGUAGES.map((lang) => (
        <button
          key={lang}
          type="button"
          className={styles.langButton}
          aria-pressed={current === lang}
          onClick={() => setAppLanguage(lang)}
        >
          {lang === "kk" ? t("app.langKk") : t("app.langRu")}
        </button>
      ))}
    </div>
  );
}
