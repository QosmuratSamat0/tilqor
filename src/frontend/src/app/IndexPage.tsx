import { useTranslation } from "react-i18next";
import { useAuth } from "../features/auth/AuthContext";
import { HomePage } from "../features/home/HomePage";
import { TodayPage } from "../features/today/TodayPage";

/** Visitors see the home page, signed-in users see «Сегодня». */
export function IndexPage() {
  const { user, isLoading } = useAuth();
  const { t } = useTranslation();
  if (isLoading) return <p role="status">{t("app.loading")}</p>;
  return user ? <TodayPage /> : <HomePage />;
}
