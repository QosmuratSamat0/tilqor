import { useSyncExternalStore } from "react";

/** The script in index.html reads the same key before the first paint. */
export const THEME_STORAGE_KEY = "tilqor_theme";
export type Theme = "light" | "dark";

function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** The theme on screen: the visitor's choice or, without one, the device setting. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme);
}

export function setAppTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Blocked storage: the choice lasts until the page is closed.
  }
  document.documentElement.dataset.theme = theme;
}
