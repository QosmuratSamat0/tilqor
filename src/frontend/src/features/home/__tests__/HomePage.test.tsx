import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, type DictionaryTerm } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { HomePage } from "../HomePage";

const term: DictionaryTerm = {
  id: 7,
  text_ru: "база данных",
  meaning: "",
  definition: "",
  domain: "it",
  source: "",
  recommended: null,
  alternatives: [{ id: 1, text_kk: "дерекқор", public_name: "Arman" }],
};

function mockSearch(count: number, results: DictionaryTerm[]) {
  return vi
    .spyOn(api.dictionary, "list")
    .mockResolvedValue({ count, next: null, previous: null, results });
}

const renderHome = (route = "/") =>
  renderWithProviders(<HomePage />, { route, path: "/", user: null });

describe("HomePage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api.catalogue, "today").mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: null,
      top_words: [],
      connector_hints: [],
    });
  });

  it("searches the dictionary only after the visitor submits a word", async () => {
    const list = mockSearch(1, [term]);
    renderHome();
    expect(list).not.toHaveBeenCalled();

    await userEvent.type(screen.getByRole("searchbox"), " база {Enter}");
    expect(await screen.findByText("дерекқор", { selector: "p" })).toBeInTheDocument();
    expect(list).toHaveBeenCalledWith({ q: "база", page: 1 });
    expect(screen.getByRole("link", { name: "база данных" })).toHaveAttribute(
      "href",
      "/dictionary/7"
    );
  });

  it("keeps the keyboard focus on the search after a word is submitted", async () => {
    mockSearch(1, [term]);
    renderHome();
    await userEvent.type(screen.getByRole("searchbox"), "база{Enter}");
    expect(await screen.findByText("дерекқор", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveFocus();

    await userEvent.type(screen.getByRole("searchbox"), " данных");
    await userEvent.click(screen.getByRole("button", { name: "Найти" }));
    expect(screen.getByRole("button", { name: "Найти" })).toHaveFocus();
  });

  it("opens with the query from the address and links to all results", async () => {
    mockSearch(
      8,
      Array.from({ length: 8 }, (_, id) => ({ ...term, id }))
    );
    renderHome("/?q=C%2B%2B");
    expect(screen.getByRole("searchbox")).toHaveValue("C++");
    expect(
      await screen.findByRole("link", { name: "Показать все результаты: 8" })
    ).toHaveAttribute("href", "/dictionary?q=C%2B%2B");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
  });

  it("says when nothing is found", async () => {
    mockSearch(0, []);
    renderHome("/?q=абв");
    expect(await screen.findByText(/По запросу «абв»/)).toBeInTheDocument();
  });

  it("shows the showcase around the search until a word is searched", async () => {
    mockSearch(1, [term]);
    renderHome();
    expect(screen.getByRole("link", { name: "Медицина" })).toHaveAttribute(
      "href",
      "/dictionary?domain=medicine"
    );
    await userEvent.click(screen.getByRole("button", { name: "Остановить движение" }));
    expect(screen.getByRole("button", { name: "Включить движение" })).toBeInTheDocument();

    await userEvent.type(screen.getByRole("searchbox"), "база{Enter}");
    expect(await screen.findByText("дерекқор", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Медицина" })).not.toBeInTheDocument();
  });

  it("shows the word of the day and the words the community prefers", async () => {
    const word = {
      id: 1,
      term_id: 5,
      text_ru: "лук",
      meaning: "оружие",
      definition: "",
      domain: "everyday" as const,
      text_kk: "садақ",
      public_name: "Arman",
    };
    vi.spyOn(api.catalogue, "today").mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: { ...word, variant: {} as never },
      top_words: [{ ...word, id: 2, term_id: 6, text_kk: "желі", preference_count: 4 }],
      connector_hints: [],
    });
    renderHome();
    expect(await screen.findByRole("link", { name: /Слово дня.*садақ/ })).toHaveAttribute(
      "href",
      "/dictionary/5"
    );
    expect(screen.getByRole("link", { name: /желі/ })).toHaveAttribute("href", "/dictionary/6");
  });

  it("leaves the daily block out when it has no content", async () => {
    renderHome();
    await waitFor(() => expect(api.catalogue.today).toHaveBeenCalled());
    expect(screen.queryByText("Слово дня")).not.toBeInTheDocument();
    expect(screen.queryByText("Сообщество выбирает")).not.toBeInTheDocument();
  });
});
