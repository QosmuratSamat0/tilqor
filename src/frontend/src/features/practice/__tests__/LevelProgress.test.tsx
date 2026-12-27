import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { api } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { LevelProgress } from "../LevelProgress";

function mockProgress(level_points: number) {
  return vi
    .spyOn(api.practice, "progress")
    .mockResolvedValue({ level: 2, points: 50 + level_points, level_points, level_size: 70 });
}

describe("LevelProgress", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows the level and the points left", async () => {
    mockProgress(20);
    renderWithProviders(<LevelProgress earned={8} />);
    expect(await screen.findByText("Уровень 2")).toBeInTheDocument();
    expect(screen.getByText("Баллы: 20 из 70")).toBeInTheDocument();
    expect(screen.getByText("До уровня 3 осталось баллов: 50")).toBeInTheDocument();
    expect(screen.queryByText(/Новый уровень/)).not.toBeInTheDocument();
  });

  it("announces a level reached with the points just earned", async () => {
    mockProgress(3);
    renderWithProviders(<LevelProgress earned={8} />);
    expect(await screen.findByText("Новый уровень: 2!")).toBeInTheDocument();
  });

  it("shows nothing when the level fails to load", async () => {
    const progress = vi.spyOn(api.practice, "progress").mockRejectedValue(new Error("offline"));
    renderWithProviders(<LevelProgress />);
    await waitFor(() => expect(progress).toHaveBeenCalled());
    expect(screen.queryByText(/Уровень/)).not.toBeInTheDocument();
  });
});
