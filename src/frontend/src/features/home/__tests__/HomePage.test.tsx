import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { api, type CurrentUser, type DailyTest } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { HomePage } from "../HomePage";

const user: CurrentUser = {
  id: 1,
  username: "arman",
  email: "arman@example.com",
  display_name: "Arman",
  role: "participant",
  accepted_terms: true,
  accepted_terms_version: "1.0",
};

const test: DailyTest = { id: 7, date: "2026-11-04", questions: [], result: null };

describe("HomePage daily test", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api.practice, "progress").mockResolvedValue({
      level: 3,
      points: 130,
      level_points: 10,
      level_size: 90,
    });
    vi.spyOn(api.catalogue, "today").mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: null,
      top_words: [],
      connector_hints: [],
    });
  });

  it("asks anonymous users to log in and does not request the test", () => {
    const today = vi.spyOn(api.practice, "today").mockResolvedValue(test);
    renderWithProviders(<HomePage />, { route: "/", path: "/", user: null });

    expect(screen.getByText(/Войдите в аккаунт, чтобы пройти/)).toBeInTheDocument();
    expect(today).not.toHaveBeenCalled();
  });

  it("invites a user who has not taken today's test", () => {
    vi.spyOn(api.practice, "today").mockResolvedValue(test);
    renderWithProviders(<HomePage />, { route: "/", path: "/", user });

    expect(screen.getByText(/ещё не проходили/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Пройти тест" })).toHaveAttribute(
      "href",
      "/practice"
    );
  });

  it("shows today's score after the test", async () => {
    vi.spyOn(api.practice, "today").mockResolvedValue({
      ...test,
      result: { score: 8, total: 10, answers: [] },
    });
    renderWithProviders(<HomePage />, { route: "/", path: "/", user });

    expect(await screen.findByText("Пройден: 8 из 10")).toBeInTheDocument();
    expect(await screen.findByText("Уровень 3")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Посмотреть разбор" })).toBeInTheDocument();
  });
});
