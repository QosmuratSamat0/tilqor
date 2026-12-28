import { describe, expect, it, vi } from "vitest";
import i18n, { getInitialLanguage, setAppLanguage } from "../index";
import ru from "../ru.json";
import kk from "../kk.json";

function collectKeyPaths(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value)) {
      keys.push(...collectKeyPaths(value as Record<string, unknown>, fullKey));
    } else {
      keys.push(fullKey);
    }
  }
  return keys.sort();
}

describe("i18n translation files (ru.json and kk.json)", () => {
  it("has identical key sets in ru.json and kk.json", () => {
    const ruKeys = collectKeyPaths(ru as Record<string, unknown>);
    const kkKeys = collectKeyPaths(kk as Record<string, unknown>);
    expect(kkKeys).toEqual(ruKeys);
    expect(ruKeys.length).toBeGreaterThan(0);
  });

  it("has a non-empty Kazakh text for every key", () => {
    const emptyKeys = collectKeyPaths(kk as Record<string, unknown>).filter((path) => {
      const value = path
        .split(".")
        .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], kk);
      return typeof value !== "string" || value.trim() === "";
    });
    expect(emptyKeys).toEqual([]);
  });

  it("keeps the same interpolation placeholders in ru.json and kk.json", () => {
    const placeholders = (text: string) => (text.match(/{{\s*\w+\s*}}/g) ?? []).sort();
    const valueAt = (root: unknown, path: string) =>
      path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], root);
    for (const path of collectKeyPaths(ru as Record<string, unknown>)) {
      expect(placeholders(String(valueAt(kk, path))), path).toEqual(
        placeholders(String(valueAt(ru, path))),
      );
    }
  });

  it("shows Kazakh texts when the language is kk", async () => {
    await i18n.changeLanguage("kk");
    expect(i18n.t("nav.dictionary")).toBe(kk.nav.dictionary);
    expect(i18n.t("nav.dictionary")).not.toBe(ru.nav.dictionary);
    await i18n.changeLanguage("ru");
  });

  it("falls back to Russian when a Kazakh value is empty", async () => {
    i18n.addResource("kk", "translation", "nav.dictionary", "");
    try {
      await i18n.changeLanguage("kk");
      expect(i18n.t("nav.dictionary")).toBe(ru.nav.dictionary);
    } finally {
      i18n.addResource("kk", "translation", "nav.dictionary", kk.nav.dictionary);
      await i18n.changeLanguage("ru");
    }
  });

  it("falls back to Russian and does not throw when localStorage throws", () => {
    const getItemSpy = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("SecurityError: localStorage is disabled");
      });
    const setItemSpy = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError: storage blocked");
      });

    try {
      expect(getInitialLanguage()).toBe("ru");
      expect(() => setAppLanguage("kk")).not.toThrow();
      expect(document.documentElement.lang).toBe("kk");
      setAppLanguage("ru");
    } finally {
      getItemSpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });
});
