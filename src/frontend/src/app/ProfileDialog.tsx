import { useEffect, useId, useRef } from "react";
import { useTranslation } from "react-i18next";
import type { CurrentUser } from "../shared/api/client";
import { Button } from "../shared/ui";
import { LanguageSwitch } from "./LanguageSwitch";
import { ThemeSwitch } from "./ThemeSwitch";
import styles from "./ProfileDialog.module.css";

export interface ProfileDialogProps {
  user: CurrentUser;
  onClose: () => void;
  onLogout: () => void;
}

export function ProfileDialog({ user, onClose, onLogout }: ProfileDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // Only the backdrop: clicks inside land on the content.
        if (event.target === ref.current) ref.current?.close();
      }}
    >
      <div className={styles.content}>
        <div className={styles.header}>
          <div>
            <h2 id={titleId} className={styles.name}>
              {user.display_name || user.username}
            </h2>
            <p className={styles.role}>{t(`roles.${user.role}`)}</p>
          </div>
          <Button variant="secondary" size="small" onClick={() => ref.current?.close()}>
            {t("profile.close")}
          </Button>
        </div>
        <div className={styles.language}>
          <strong>{t("app.languageLabel")}</strong>
          <LanguageSwitch />
        </div>
        <div className={styles.language}>
          <strong>{t("app.themeLabel")}</strong>
          <ThemeSwitch />
        </div>
        <div>
          <Button
            onClick={() => {
              ref.current?.close();
              onLogout();
            }}
          >
            {t("nav.logout")}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
