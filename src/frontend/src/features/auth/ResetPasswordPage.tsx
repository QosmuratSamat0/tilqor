import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { api, ApiError, type FieldErrors } from "../../shared/api/client";
import { errorFeedback } from "../../shared/i18n/feedback";
import { Button, ErrorMessage, Field } from "../../shared/ui";
import { useAuth } from "./AuthContext";
import styles from "./AuthPages.module.css";

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const { refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  // The link data is after "#", so the browser does not send it to the hosting server.
  const link = new URLSearchParams(useLocation().hash.slice(1));
  const uid = link.get("uid") ?? "";
  const token = link.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [rejectedToken, setRejectedToken] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const linkInvalid = !uid || !token || rejectedToken === token;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDetailError(null);
    setFieldErrors({});

    if (password !== repeat) {
      setFieldErrors({ repeat: [t("auth.passwordsDiffer")] });
      return;
    }

    setSubmitting(true);
    try {
      await api.auth.csrf().catch(() => undefined);
      await api.auth.confirmPasswordReset({ uid, token, password });
      // The reset ends every session, also one in this browser.
      await refreshUser();
      queryClient.clear();
      navigate("/login", { replace: true, state: { passwordChanged: true } });
    } catch (err) {
      const feedback = err instanceof ApiError ? errorFeedback(err, t) : null;
      // A link with extra or missing characters can also be refused as a wrong uid or token field.
      const linkRefused =
        feedback?.fields.uid ||
        feedback?.fields.token ||
        (err instanceof ApiError && err.code === "reset_link_invalid");
      if (linkRefused) {
        setRejectedToken(token);
      } else if (feedback?.fields.password) {
        setFieldErrors(feedback.fields);
      } else {
        setDetailError(feedback?.detail ?? t("auth.requestFailed"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className={styles.wrapper}>
      <h1 className={styles.title}>{t("auth.resetPasswordTitle")}</h1>

      {linkInvalid ? (
        <>
          <ErrorMessage>{t("feedback.error.reset_link_invalid")}</ErrorMessage>
          <Link to="/forgot-password">{t("auth.requestNewLink")}</Link>
        </>
      ) : (
        <>
          <p className={styles.subtitle}>{t("auth.resetPasswordSubtitle")}</p>
          {detailError ? <ErrorMessage>{detailError}</ErrorMessage> : null}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate>
            <Field
              label={t("auth.newPasswordLabel")}
              name="password"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={fieldErrors.password}
            />

            <Field
              label={t("auth.repeatPasswordLabel")}
              name="repeat"
              type="password"
              autoComplete="new-password"
              required
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              error={fieldErrors.repeat}
            />

            <div className={styles.actions}>
              <Button type="submit" variant="primary" disabled={submitting}>
                {submitting ? t("auth.resetPasswordSubmitting") : t("auth.resetPasswordButton")}
              </Button>
            </div>
          </form>
        </>
      )}
    </section>
  );
}
