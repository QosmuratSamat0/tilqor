import { afterEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api } from "../../../shared/api/client";
import { makeUser } from "../../../test/factories";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { DictionaryListPage } from "../DictionaryListPage";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("DictionaryListPage meanings", () => {
  it("shows one card per meaning and no label for a word with one meaning", async () => {
    vi.spyOn(api.dictionary, "list").mockResolvedValue({
      count: 3,
      next: null,
      previous: null,
      results: [
        ["лук", "овощ"],
        ["лук", "оружие"],
        ["кэш", ""],
      ].map(([text_ru, meaning], index) => ({
        id: index + 1,
        text_ru,
        meaning,
        definition: "",
        domain: "everyday" as const,
        source: "",
        recommended: null,
        alternatives: [],
      })),
    });

    renderWithProviders(<DictionaryListPage />, { route: "/dictionary" });

    await screen.findByRole("heading", { name: "кэш" });
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((item) => item.textContent)
    ).toEqual(["лук · овощ", "лук · оружие", "кэш"]);
  });
});

describe("DictionaryListPage rows", () => {
  it("shows the translation, falls back to alternatives and filters by topic", async () => {
    const term = {
      id: 1,
      text_ru: "база данных",
      meaning: "",
      definition: "",
      domain: "it" as const,
      source: "",
      recommended: { id: 1, text_kk: "дерекқор", public_name: "Arman", reason: "" },
      alternatives: [{ id: 2, text_kk: "деректер базасы", public_name: "Dana" }],
    };
    const list = vi.spyOn(api.dictionary, "list").mockResolvedValue({
      count: 2,
      next: null,
      previous: null,
      results: [term, { ...term, id: 2, text_ru: "база", recommended: null }],
    });
    renderWithProviders(<DictionaryListPage />, { route: "/dictionary?q=база" });

    expect(await screen.findByRole("link", { name: "база данных" })).toHaveAttribute(
      "href",
      "/dictionary/1"
    );
    expect(screen.getByRole("searchbox")).toHaveValue("база");
    expect(screen.getByText("дерекқор")).toBeInTheDocument();
    expect(screen.getAllByText("деректер базасы")).toHaveLength(2);
    expect(
      screen.getByText("Рекомендуемый вариант ещё выбирается сообществом")
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Медицина" }));
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: "база", domain: "medicine", page: 1 })
    );
    expect(screen.getByRole("button", { name: "Медицина" })).toHaveAttribute(
      "aria-pressed",
      "true"
    );
  });
});

describe("DictionaryListPage export links", () => {
  it("shows visitors no downloads", async () => {
    vi.spyOn(api.dictionary, "list").mockResolvedValue({
      count: 0, next: null, previous: null, results: [],
    });

    renderWithProviders(<DictionaryListPage />, { route: "/dictionary" });
    await screen.findByText("Термины не найдены");

    expect(screen.queryByRole("link", { name: /CSV|JSON/i })).not.toBeInTheDocument();
  });

  it.each(["", "https://api.example.test"])(
    "uses the API base '%s' for both dataset downloads",
    async (base) => {
      vi.stubEnv("VITE_API_BASE_URL", base);
      vi.spyOn(api.dictionary, "list").mockResolvedValue({
        count: 0, next: null, previous: null, results: [],
      });

      renderWithProviders(<DictionaryListPage />, {
        route: "/dictionary",
        user: makeUser(),
      });
      await screen.findByRole("link", { name: /CSV/i });

      expect(screen.getByRole("link", { name: /CSV/i })).toHaveAttribute(
        "href", `${base}/api/exports/dataset.csv`
      );
      expect(screen.getByRole("link", { name: /JSON/i })).toHaveAttribute(
        "href", `${base}/api/exports/dataset.json`
      );
    }
  );
});

describe("DictionaryListPage empty result", () => {
  it("offers a way out of a search without results", async () => {
    const list = vi.spyOn(api.dictionary, "list").mockResolvedValue({
      count: 0, next: null, previous: null, results: [],
    });
    renderWithProviders(<DictionaryListPage />, { route: "/dictionary?q=абв&domain=it" });

    await userEvent.click(await screen.findByRole("button", { name: "Сбросить поиск" }));
    await waitFor(() =>
      expect(list).toHaveBeenLastCalledWith({ q: undefined, domain: undefined, page: 1 })
    );
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });
});
