import { useState } from "react";
import { Link, NavLink, Outlet, ScrollRestoration } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Motif } from "../shared/ui";
import { AcceptTermsBanner } from "../features/auth/AcceptTermsBanner";
import { useAuth } from "../features/auth/AuthContext";
import { canReview } from "../features/auth/roles";
import { countToEdit, formatQueueCount } from "../features/today/dailyProgress";
import { useOwnContributions, useReviewQueue } from "../features/today/queries";
import { CompactLanguageSwitch } from "./LanguageSwitch";
import { CompactThemeSwitch } from "./ThemeSwitch";
import { ProfileDialog } from "./ProfileDialog";
import styles from "./Layout.module.css";

const ICONS = {
  home: "M12 3l2.6 5.6L20 11l-5.4 2.4L12 19l-2.6-5.6L4 11l5.4-2.4z",
  tasks: "M7 7h13v13H7zM4 16V4h12",
  review: "M4 12.5l5 5L20 6.5",
  dictionary:
    "M12 6C10 4 7 4 4 4.5v14c3-.5 6-.5 8 1.5 2-2 5-2 8-1.5v-14C17 4 14 4 12 6zM12 6v14",
  my: "M4 4h16v16H4zM12 4v16M4 12h16",
};

interface MenuItemProps {
  to: string;
  icon: keyof typeof ICONS;
  label: string;
  counter?: string | null;
}

function MenuItem({ to, icon, label, counter }: MenuItemProps) {
  const { t } = useTranslation();
  return (
    <NavLink to={to} end={to === "/"} className={styles.navLink}>
      <svg viewBox="0 0 24 24" className={styles.navIcon} aria-hidden="true">
        <path d={ICONS[icon]} />
      </svg>
      <span className={styles.navLabel}>{label}</span>
      {counter ? (
        <>
          <span className={styles.counter} aria-hidden="true">
            {counter}
          </span>
          <span className="visually-hidden">, {t("nav.counter", { value: counter })}</span>
        </>
      ) : null}
    </NavLink>
  );
}

function Logo() {
  const { t } = useTranslation();
  return (
    <Link to="/" className={styles.logo} aria-label={t("app.brand")}>
      <Motif name="flower" className={styles.logoMark} />
      <span className={styles.logoText}>{t("app.brand")}</span>
    </Link>
  );
}

function VisitorControls() {
  const { t } = useTranslation();
  return (
    <div className={styles.visitor}>
      <CompactThemeSwitch />
      <CompactLanguageSwitch />
      <Link to="/login" className={styles.authLink}>
        {t("nav.login")}
      </Link>
      <Link to="/register" className={styles.registerLink}>
        {t("nav.register")}
      </Link>
    </div>
  );
}

export function Layout() {
  const { t } = useTranslation();
  const { user, isLoading, logout } = useAuth();
  const [profileOpen, setProfileOpen] = useState(false);
  const contributions = useOwnContributions();
  const queue = useReviewQueue();

  // A failed request hides its counter, even when older data is still in the cache.
  const toEdit =
    contributions.data && !contributions.isError ? countToEdit(contributions.data) : 0;
  const toReview = queue.data && !queue.isError ? queue.data.length : 0;

  const name = user ? user.display_name || user.username : "";
  const avatar = (
    <span className={styles.avatar} aria-hidden="true">
      {name.charAt(0).toUpperCase()}
    </span>
  );

  return (
    <div className={`${styles.shell} ${user ? "" : styles.shellVisitor}`.trim()}>
      <ScrollRestoration />
      <header className={styles.top}>
        <Logo />
        {user || isLoading ? null : (
          <NavLink to="/dictionary" className={`${styles.authLink} ${styles.topNav}`}>
            {t("nav.dictionary")}
          </NavLink>
        )}
        {user ? (
          <button
            type="button"
            className={styles.profile}
            aria-haspopup="dialog"
            aria-label={t("profile.open", { name })}
            onClick={() => setProfileOpen(true)}
          >
            {avatar}
          </button>
        ) : isLoading ? null : (
          <VisitorControls />
        )}
      </header>

      {user ? (
        <div className={styles.side}>
          <div className={styles.sideLogo}>
            <Logo />
          </div>
          <nav className={styles.nav} aria-label={t("nav.label")}>
            <MenuItem to="/" icon="home" label={t("nav.today")} />
            <MenuItem to="/tasks" icon="tasks" label={t("nav.tasks")} />
            {canReview(user) ? (
              <MenuItem
                to="/review"
                icon="review"
                label={t("nav.review")}
                counter={toReview > 0 ? formatQueueCount(toReview) : null}
              />
            ) : null}
            <MenuItem to="/dictionary" icon="dictionary" label={t("nav.dictionary")} />
            <MenuItem
              to="/my"
              icon="my"
              label={t("nav.my")}
              counter={toEdit > 0 ? String(toEdit) : null}
            />
          </nav>
          <div className={styles.sideFooter}>
            <button
              type="button"
              className={styles.profile}
              aria-haspopup="dialog"
              onClick={() => setProfileOpen(true)}
            >
              {avatar}
              <span className={styles.profileText}>
                <strong>{name}</strong>
                <small>{t(`roles.${user.role}`)}</small>
              </span>
            </button>
          </div>
        </div>
      ) : null}

      <div className={styles.content}>
        <AcceptTermsBanner />
        <main className={styles.main}>
          <Outlet />
        </main>
        <footer className={styles.footer}>{t("app.footerLicence")}</footer>
      </div>

      {user && profileOpen ? (
        <ProfileDialog
          user={user}
          onClose={() => setProfileOpen(false)}
          onLogout={() => void logout()}
        />
      ) : null}
    </div>
  );
}
