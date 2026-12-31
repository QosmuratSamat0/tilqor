import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, type DailyTest, type QueueItem } from "../../../shared/api/client";
import { makeContribution, makeUser } from "../../../test/factories";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { TodayPage } from "../TodayPage";

const test: DailyTest = {
  id: 7,
  date: "2026-11-04",
  questions: [
    { kind: "ru_to_kk", domain: "it", prompt: "сеть", hint: "", options: ["желі", "жад"] },
  ],
  result: null,
};
const doneTest = { ...test, result: { score: 8, total: 10, answers: [] } };

function answersToday(count: number) {
  const now = new Date().toISOString();
  return Array.from({ length: count }, (_, index) => makeContribution(index + 1, [now]));
}

function mockAll() {
  return {
    me: vi.spyOn(api.contributions, "me").mockResolvedValue([]),
    queue: vi.spyOn(api.reviews, "queue").mockResolvedValue([]),
    practice: vi.spyOn(api.practice, "today").mockResolvedValue(doneTest),
    catalogue: vi.spyOn(api.catalogue, "today").mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: {
        id: 1,
        term_id: 5,
        text_ru: "лук",
        meaning: "оружие",
        definition: "",
        domain: "everyday",
        text_kk: "садақ",
        public_name: "Arman",
        variant: {} as never,
      },
      top_words: [],
      connector_hints: [
        ["но", "бірақ", "Келдім, бірақ кеш қалдым."],
        ["например", "мысалы", ""],
      ].map(([text_ru, text_kk, example_kk], index) => ({
        id: index + 1,
        text_ru,
        text_kk,
        example_kk,
        example_ru: "",
        source: "",
        licence: "",
      })),
    }),
    tasks: vi
      .spyOn(api.tasks, "list")
      .mockResolvedValue({ count: 12, next: null, previous: null, results: [] }),
  };
}

function renderToday(role: Parameters<typeof makeUser>[0] = "participant") {
  return renderWithProviders(<TodayPage />, { route: "/", path: "/", user: makeUser(role) });
}

describe("TodayPage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    [0, 0, "Начать", "/tasks"],
    [3, 3, "Продолжить", "/tasks"],
    [10, 10, "Посмотреть итог", "/my"],
    [12, 10, "Посмотреть итог", "/my"],
  ])("draws the ornament for %i answers", async (answers, parts, button, href) => {
    mockAll().me.mockResolvedValue(answersToday(answers));
    renderToday();

    const ornament = await screen.findByRole("img", { name: `Узор дня: ${parts} из 10` });
    expect(ornament.querySelectorAll("[data-part]")).toHaveLength(parts);
    expect(screen.getByRole("link", { name: button })).toHaveAttribute("href", href);
  });

  it("lists what waits for a reviewer", async () => {
    const mocks = mockAll();
    mocks.me.mockResolvedValue([
      makeContribution(1, ["2026-01-01T07:00:00Z", "needs_edit"]),
    ]);
    mocks.queue.mockResolvedValue(Array.from({ length: 20 }, () => ({}) as QueueItem));
    mocks.practice.mockResolvedValue(test);
    renderToday("reviewer");

    expect(await screen.findByRole("link", { name: /^1\s*Ваш перевод/ })).toHaveAttribute(
      "href",
      "/my"
    );
    expect(screen.getByRole("link", { name: /^20\+\s*Переводы ждут/ })).toHaveAttribute(
      "href",
      "/review"
    );
    expect(screen.getByRole("link", { name: /Тест дня/ })).toHaveAttribute(
      "href",
      "/practice"
    );
    expect(screen.queryByText(/Всё разобрано/)).not.toBeInTheDocument();
  });

  it("does not request the review queue for a participant", async () => {
    const { queue } = mockAll();
    renderToday();

    expect(await screen.findByText(/Всё разобрано/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "К заданиям" })).toHaveAttribute("href", "/tasks");
    expect(queue).not.toHaveBeenCalled();
  });

  it("shows the score once the daily test is done", async () => {
    mockAll();
    renderToday();
    expect(
      await screen.findByRole("link", { name: /Тест дня пройден: 8 из 10/ })
    ).toHaveAttribute("href", "/practice");
  });

  it("shows the word of the day with its meaning and link", async () => {
    mockAll();
    renderToday();
    expect(await screen.findByText("садақ")).toBeInTheDocument();
    expect(screen.getByText("лук").textContent).toBe("лук · оружие");
    expect(screen.getByRole("link", { name: "Открыть" })).toHaveAttribute(
      "href",
      "/dictionary/5"
    );
  });

  it("switches the connector and shows an example only if there is one", async () => {
    mockAll();
    renderToday();
    expect(await screen.findByText("бірақ")).toBeInTheDocument();
    expect(screen.getByText("Келдім, бірақ кеш қалдым.")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "например" }));
    expect(screen.getByText("мысалы")).toBeInTheDocument();
    expect(screen.queryByText("Келдім, бірақ кеш қалдым.")).not.toBeInTheDocument();
  });

  it("links topics to the filtered list with the number of tasks", async () => {
    mockAll();
    renderToday();
    expect(await screen.findByRole("link", { name: /Медицина\s*Заданий: 12/ })).toHaveAttribute(
      "href",
      "/tasks?domain=medicine"
    );
  });

  it.each(["me", "practice", "catalogue", "tasks"] as const)(
    "keeps the other blocks when the %s request fails, and retries it",
    async (broken) => {
      const mocks = mockAll();
      mocks[broken].mockRejectedValue(new Error("offline"));
      renderToday();

      expect((await screen.findAllByRole("alert")).length).toBeGreaterThan(0);
      const ornament = () => screen.queryByRole("img", { name: /Узор дня/ });
      if (broken !== "me") await waitFor(() => expect(ornament()).toBeInTheDocument());
      if (broken !== "practice" && broken !== "me") {
        expect(await screen.findByText(/Тест дня пройден/)).toBeInTheDocument();
      }
      if (broken !== "catalogue") expect(await screen.findByText("садақ")).toBeInTheDocument();
      if (broken !== "tasks") {
        expect(await screen.findAllByText("Заданий: 12")).toHaveLength(4);
      }
      expect(screen.queryByText(/Всё разобрано/)).toBe(
        broken === "me" || broken === "practice"
          ? null
          : screen.getByText(/Всё разобрано/)
      );

      const calls = mocks[broken].mock.calls.length;
      await userEvent.click(screen.getAllByRole("button", { name: "Повторить" })[0]);
      expect(mocks[broken].mock.calls.length).toBeGreaterThan(calls);
    }
  );

  it("has empty states when nothing is published", async () => {
    const mocks = mockAll();
    mocks.catalogue.mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: null,
      top_words: [],
      connector_hints: [],
    });
    mocks.tasks.mockResolvedValue({ count: 0, next: null, previous: null, results: [] });
    renderToday();
    expect(await screen.findByText(/слово дня ещё не выбрано/)).toBeInTheDocument();
    expect(screen.getByText("Список связок пока пуст.")).toBeInTheDocument();
    expect(await screen.findAllByText("Заданий пока нет")).toHaveLength(4);
  });
});
