import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { api, ApiError, type FieldErrors } from "../../shared/api/client";
import { errorFeedback } from "../../shared/i18n/feedback";
import { Button, ErrorMessage, Field } from "../../shared/ui";
import styles from "./AuthPages.module.css";

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setSent(false);
    setDetailError(null);
    setFieldErrors({});

    try {
      await api.auth.csrf().catch(() => undefined);
      await api.auth.requestPasswordReset(email);
      setSent(true);
    } catch (err) {
      if (err instanceof ApiError && err.hasFieldErrors) {
        setFieldErrors(errorFeedback(err, t).fields);
      } else {
        const detail = err instanceof ApiError ? errorFeedback(err, t).detail : null;
        setDetailError(detail ?? t("auth.requestFailed"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.wrapper}>
      <h1 className={styles.title}>{t("auth.forgotPasswordTitle")}</h1>
      <p className={styles.subtitle}>{t("auth.forgotPasswordSubtitle")}</p>

      {sent ? (
        <div className={styles.success} role="status">
          {t("auth.resetLinkSent")}
        </div>
      ) : null}
      {detailError ? <ErrorMessage>{detailError}</ErrorMessage> : null}

      <form onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Field
          label={t("auth.emailLabel")}
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />

        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? t("auth.resetLinkSubmitting") : t("auth.resetLinkButton")}
          </Button>
        </div>
      </form>

      <div className={styles.switchPrompt}>
        <Link to="/login">{t("auth.backToLogin")}</Link>
      </div>
    </section>
  );
}
