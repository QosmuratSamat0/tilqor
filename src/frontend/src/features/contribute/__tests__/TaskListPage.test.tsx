import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { api } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { TaskListPage } from "../TaskListPage";

const createdAt = "2026-04-01T10:00:00Z";

function mockTasks() {
  vi.spyOn(api.tasks, "list").mockResolvedValue({
    count: 2,
    next: null,
    previous: null,
    results: [
      {
        id: 1,
        type: "translation",
        domain: "it",
        text_ru: "Сервер не отвечает.",
        meaning: "",
        definition: "",
        created_at: createdAt,
      },
      {
        id: 2,
        type: "translation",
        domain: "it",
        text_ru: "Сеть работает.",
        meaning: "",
        definition: "",
        created_at: createdAt,
      },
    ],
  });
}

function card(text: string): HTMLElement {
  return screen.getByText(text).closest("li")!;
}

describe("TaskListPage own submission mark", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockTasks();
  });

  it("shows the latest own status only on tasks the user has submitted", async () => {
    vi.spyOn(api.contributions, "me").mockResolvedValue([
      {
        id: 50,
        task_id: 1,
        task_type: "translation",
        domain: "it",
        text_ru: "Сервер не отвечает.",
        meaning: "",
        created_at: createdAt,
        versions: [
          {
            id: 101,
            number: 1,
            text_kk: "Сервер жауап бермейді",
            status: "needs_edit",
            decision_reasons: [],
            created_at: createdAt,
          },
          {
            id: 102,
            number: 2,
            text_kk: "Сервер жауап бермей тұр.",
            status: "accepted",
            decision_reasons: [],
            created_at: createdAt,
          },
        ],
      },
    ]);

    renderWithProviders(<TaskListPage />, { route: "/tasks", path: "/tasks" });

    expect(await screen.findByText("Принято")).toBeInTheDocument();
    expect(within(card("Сервер не отвечает.")).getByText("Принято")).toBeInTheDocument();
    expect(screen.queryByText("Нужна правка")).not.toBeInTheDocument();
    expect(
      within(card("Сеть работает.")).queryByText(/Статус вашего варианта/)
    ).not.toBeInTheDocument();
  });

  it("shows the meaning label only for words that have one", async () => {
    vi.spyOn(api.contributions, "me").mockResolvedValue([]);
    vi.spyOn(api.tasks, "list").mockResolvedValue({
      count: 3,
      next: null,
      previous: null,
      results: [
        ["лук", "овощ"],
        ["лук", "оружие"],
        ["кэш", ""],
      ].map(([text_ru, meaning], index) => ({
        id: index + 1,
        type: "term" as const,
        domain: "everyday" as const,
        text_ru,
        meaning,
        definition: "",
        created_at: createdAt,
      })),
    });

    renderWithProviders(<TaskListPage />, { route: "/tasks", path: "/tasks" });

    const items = await screen.findAllByText(/^(лук|кэш)$/);
    expect(items.map((item) => item.textContent)).toEqual([
      "лук · овощ",
      "лук · оружие",
      "кэш",
    ]);
  });

  it("keeps the task list usable when own submissions fail to load", async () => {
    const me = vi.spyOn(api.contributions, "me").mockRejectedValue(new Error("offline"));

    renderWithProviders(<TaskListPage />, { route: "/tasks", path: "/tasks" });

    expect(await screen.findByText("Сервер не отвечает.")).toBeInTheDocument();
    await waitFor(() => expect(me).toHaveBeenCalled());
    expect(screen.getAllByRole("link", { name: "Открыть задание" })).toHaveLength(2);
    expect(screen.queryByText(/Статус вашего варианта/)).not.toBeInTheDocument();
  });
});
