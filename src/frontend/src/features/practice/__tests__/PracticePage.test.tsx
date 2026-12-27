import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, ApiError, type DailyTest } from "../../../shared/api/client";
import { renderWithProviders } from "../../../test/renderWithProviders";
import { PracticePage } from "../PracticePage";

const test: DailyTest = {
  id: 7,
  date: "2026-12-27",
  result: null,
  questions: [
    {
      kind: "ru_to_kk",
      domain: "it",
      prompt: "приложение",
      hint: "Программа для телефона.",
      options: ["жүйе", "қосымша", "дерекқор", "кесте"],
    },
    {
      kind: "kk_to_ru",
      domain: "everyday",
      prompt: "пәтер",
      hint: "",
      options: ["квартира", "скидка", "договор", "подпись"],
    },
  ],
};

const result: DailyTest["result"] = {
  score: 1,
  total: 2,
  answers: [
    { chosen: 1, correct: 1, is_correct: true, is_verified: true, term_id: 3 },
    { chosen: null, correct: 0, is_correct: false, is_verified: false, term_id: 4 },
  ],
};

function renderPage() {
  renderWithProviders(<PracticePage />, { route: "/practice", path: "/practice" });
}

async function answerAll() {
  const user = userEvent.setup();
  expect(await screen.findByText("Вопрос 1 из 2")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Дальше" })).toBeDisabled();
  await user.click(screen.getByRole("radio", { name: "қосымша" }));
  await user.click(screen.getByRole("button", { name: "Дальше" }));
  expect(screen.getByText("Вопрос 2 из 2")).toBeInTheDocument();
  await user.click(screen.getByRole("radio", { name: "Не знаю" }));
  await user.click(screen.getByRole("button", { name: "Завершить тест" }));
}

describe("PracticePage", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api.practice, "progress")
      .mockResolvedValueOnce({ level: 1, points: 49, level_points: 49, level_size: 50 })
      .mockResolvedValue({ level: 2, points: 50, level_points: 0, level_size: 70 });
  });

  it("sends the chosen options and shows the score with the right answers", async () => {
    vi.spyOn(api.practice, "today").mockResolvedValue(test);
    const submit = vi.spyOn(api.practice, "submit").mockResolvedValue(result!);
    renderPage();
    await answerAll();

    expect(submit).toHaveBeenCalledWith(7, [1, null]);
    expect(await screen.findByText("Ваш результат: 1 из 2")).toBeInTheDocument();
    expect(await screen.findByText("Новый уровень: 2!")).toBeInTheDocument();
    expect(screen.getByText("Ваш ответ: Не знаю")).toBeInTheDocument();
    expect(screen.getByText("Правильный ответ: квартира")).toBeInTheDocument();
    expect(screen.getAllByText(/ещё проходит проверку/)).toHaveLength(1);
  });

  it("keeps the answers when sending fails", async () => {
    vi.spyOn(api.practice, "today").mockResolvedValue(test);
    vi.spyOn(api.practice, "submit").mockRejectedValue(new Error("offline"));
    renderPage();
    await answerAll();

    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Не знаю" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Завершить тест" })).toBeEnabled();
  });

  it("loads the saved result when the test was completed elsewhere", async () => {
    vi.spyOn(api.practice, "today")
      .mockResolvedValueOnce(test)
      .mockResolvedValue({ ...test, result });
    vi.spyOn(api.practice, "submit").mockRejectedValue(
      new ApiError(409, "Done", { detail: "Done", code: "test_already_completed" })
    );
    renderPage();
    await answerAll();
    expect(await screen.findByText("Ваш результат: 1 из 2")).toBeInTheDocument();
  });

  it("explains when there are not enough terms for a test", async () => {
    vi.spyOn(api.practice, "today").mockResolvedValue({
      id: null,
      date: "2026-12-27",
      questions: [],
      result: null,
    });
    renderPage();
    expect(await screen.findByText("Тест пока не готов")).toBeInTheDocument();
  });
});
