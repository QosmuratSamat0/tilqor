import { afterEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../../shared/i18n";
import { THEME_STORAGE_KEY } from "../../shared/theme";
import { CompactThemeSwitch, ThemeSwitch } from "../ThemeSwitch";
import html from "../../../index.html?raw";

describe("theme switch", () => {
  afterEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    delete document.documentElement.dataset.theme;
  });

  it("switches the page, saves the choice and keeps both controls in step", async () => {
    render(
      <>
        <CompactThemeSwitch />
        <ThemeSwitch />
      </>
    );
    await userEvent.click(screen.getByRole("button", { name: "Включить тёмную тему" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");

    await userEvent.click(await screen.findByRole("button", { name: "Включить светлую тему" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("uses the same storage key in index.html", () => {
    expect(html).toContain(`"${THEME_STORAGE_KEY}"`);
  });
});
