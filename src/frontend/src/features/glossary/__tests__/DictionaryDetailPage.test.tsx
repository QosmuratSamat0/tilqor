import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { api } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { DictionaryDetailPage } from "../DictionaryDetailPage";
import { DictionaryListPage } from "../DictionaryListPage";

describe("DictionaryDetailPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the meaning label next to the word", async () => {
    vi.spyOn(api.dictionary, "detail").mockResolvedValueOnce({
      id: 43,
      text_ru: "лук",
      meaning: "овощ",
      definition: "",
      domain: "everyday",
      source: "",
      recommended: null,
      alternatives: [{ id: 410, text_kk: "пияз", public_name: "Nurlan" }],
      pending: [],
    });

    renderWithProviders(<DictionaryDetailPage />, {
      route: "/dictionary/43",
      path: "/dictionary/:id",
    });

    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("лук · овощ");
    // Without a recommended variant the accepted one is the answer, shown once.
    expect(screen.getByText("пияз")).toBeInTheDocument();
    expect(
      screen.getByText("Рекомендуемый вариант ещё выбирается сообществом")
    ).toBeInTheDocument();
  });

  it("renders pending variants in a clearly separated section from accepted recommended and alternative variants", async () => {
    vi.spyOn(api.dictionary, "detail").mockResolvedValueOnce({
      id: 42,
      text_ru: "Сетевой экран",
      meaning: "",
      definition: "Система защиты компьютерной сети.",
      domain: "it",
      source: "Open Glossary",
      recommended: {
        id: 401,
        text_kk: "Желілік қалқан",
        public_name: "Tilqor team",
        reason: "Наиболее популярный принятый вариант.",
      },
      alternatives: [
        {
          id: 402,
          text_kk: "Брандмауэр",
          public_name: "Nurlan",
        },
      ],
      pending: [
        {
          id: 403,
          text_kk: "Қорғаныс экраны",
          public_name: "Aigerim",
          status: "in_review",
        },
      ],
    });

    renderWithProviders(<DictionaryDetailPage />, {
      route: "/dictionary/42",
      path: "/dictionary/:id",
      user: {
        id: 1,
        username: "arman",
        email: "arman@example.com",
        display_name: "Arman",
        role: "participant",
        accepted_terms: true,
        accepted_terms_version: "1.0",
      },
    });

    expect(await screen.findByText("Сетевой экран")).toBeInTheDocument();

    const recommendedSection = screen.getByRole("region", {
      name: /Рекомендуемый перевод/i,
    });
    expect(
      within(recommendedSection).getByText("Желілік қалқан")
    ).toBeInTheDocument();
    expect(
      within(recommendedSection).queryByText("Қорғаныс экраны")
    ).not.toBeInTheDocument();

    const alternativesSection = screen.getByRole("region", {
      name: /Альтернативные принятые варианты/i,
    });
    expect(
      within(alternativesSection).getByText("Брандмауэр")
    ).toBeInTheDocument();
    expect(
      within(alternativesSection).queryByText("Қорғаныс экраны")
    ).not.toBeInTheDocument();

    const pendingSection = screen.getByRole("region", {
      name: /На проверке \(ещё не приняты\)/i,
    });
    expect(
      within(pendingSection).getByText("Қорғаныс экраны")
    ).toBeInTheDocument();
    expect(within(pendingSection).getByText("На проверке")).toBeInTheDocument();
  });

  it("goes back to the same search and topic", async () => {
    const term = {
      id: 43,
      text_ru: "лук",
      meaning: "",
      definition: "",
      domain: "everyday" as const,
      source: "",
      recommended: null,
      alternatives: [],
    };
    vi.spyOn(api.dictionary, "detail").mockResolvedValue({ ...term, pending: [] });
    const list = vi.spyOn(api.dictionary, "list").mockResolvedValue({
      count: 1,
      next: null,
      previous: null,
      results: [term],
    });
    renderWithProviders(
      <Routes>
        <Route path="/dictionary" element={<DictionaryListPage />} />
        <Route path="/dictionary/:id" element={<DictionaryDetailPage />} />
      </Routes>,
      { route: "/dictionary?q=лук&domain=everyday" }
    );

    await userEvent.click(await screen.findByRole("link", { name: "лук" }));
    await screen.findByRole("heading", { level: 1, name: "лук" });
    await userEvent.click(screen.getByRole("link", { name: /Назад к словарю/ }));

    expect(await screen.findByRole("searchbox")).toHaveValue("лук");
    expect(list).toHaveBeenLastCalledWith({ q: "лук", domain: "everyday", page: 1 });
  });
});
