import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation, useNavigate } from "react-router-dom";
import { api } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { makeContribution, makeUser } from "../../../test/factories";
import { TaskListPage } from "../TaskListPage";

const signedIn = { route: "/tasks", path: "/tasks", user: makeUser() };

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

    renderWithProviders(<TaskListPage />, signedIn);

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

    renderWithProviders(<TaskListPage />, signedIn);

    const items = await screen.findAllByText(/^(лук|кэш)$/);
    expect(items.map((item) => item.textContent)).toEqual([
      "лук · овощ",
      "лук · оружие",
      "кэш",
    ]);
  });

  it("keeps the task list usable when own submissions fail to load", async () => {
    const me = vi.spyOn(api.contributions, "me").mockRejectedValue(new Error("offline"));

    renderWithProviders(<TaskListPage />, signedIn);

    expect(await screen.findByText("Сервер не отвечает.")).toBeInTheDocument();
    await waitFor(() => expect(me).toHaveBeenCalled());
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.queryByText(/Статус вашего варианта/)).not.toBeInTheDocument();
  });
});

function Probe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="search">{location.search}</output>
      <button onClick={() => void navigate(-1)}>back</button>
    </>
  );
}

describe("TaskListPage filters and ornament", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockTasks();
    vi.spyOn(api.contributions, "me").mockResolvedValue([]);
  });

  function renderAt(route: string) {
    renderWithProviders(
      <>
        <TaskListPage />
        <Probe />
      </>,
      { ...signedIn, route }
    );
  }
  const search = () => screen.getByTestId("search").textContent;
  const chip = (name: string) => screen.getByRole("button", { name });

  it("reads the filters and page from the URL", async () => {
    renderAt("/tasks?domain=medicine&type=term&page=2");
    expect(chip("Медицина")).toHaveAttribute("aria-pressed", "true");
    expect(chip("Выбор слова")).toHaveAttribute("aria-pressed", "true");
    expect(chip("Все темы")).toHaveAttribute("aria-pressed", "false");
    await waitFor(() =>
      expect(api.tasks.list).toHaveBeenCalledWith({
        domain: "medicine",
        type: "term",
        page: 2,
      })
    );
  });

  it("returns to page 1 when a filter changes, and Back restores the old one", async () => {
    renderAt("/tasks?domain=it&page=3");
    await userEvent.click(chip("Перевод"));
    expect(search()).toBe("?domain=it&type=translation");
    await userEvent.click(chip("Все темы"));
    expect(search()).toBe("?type=translation");

    await userEvent.click(chip("back"));
    await userEvent.click(chip("back"));
    expect(search()).toBe("?domain=it&page=3");
    expect(chip("ИТ")).toHaveAttribute("aria-pressed", "true");
    expect(chip("Любой тип")).toHaveAttribute("aria-pressed", "true");
  });

  it("clears the filters from the empty state", async () => {
    vi.mocked(api.tasks.list).mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });
    renderAt("/tasks?domain=it&type=term");
    await userEvent.click(await screen.findByRole("button", { name: "Показать все" }));
    expect(search()).toBe("");
  });

  it("shows today's ornament and opens a task from its row", async () => {
    vi.mocked(api.contributions.me).mockResolvedValue([
      makeContribution(1, [new Date().toISOString()]),
      makeContribution(2, ["2026-01-01T07:00:00Z"]),
    ]);
    renderAt("/tasks");
    expect(await screen.findByRole("img", { name: "Узор дня: 1 из 10" })).toBeInTheDocument();
    expect(screen.getByText("1 из 10")).toBeInTheDocument();
    expect(await screen.findByRole("link", { name: /Сервер не отвечает/ })).toHaveAttribute(
      "href",
      "/tasks/1"
    );
  });
});
