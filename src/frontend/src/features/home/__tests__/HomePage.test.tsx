import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { api } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { HomePage } from "../HomePage";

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

  it("asks visitors to log in and does not request the daily test", () => {
    const today = vi.spyOn(api.practice, "today");
    renderWithProviders(<HomePage />, { route: "/", path: "/", user: null });

    expect(screen.getByText(/Войдите в аккаунт, чтобы пройти/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Пройти тест" })).toHaveAttribute(
      "href",
      "/practice"
    );
    expect(today).not.toHaveBeenCalled();
  });
});
