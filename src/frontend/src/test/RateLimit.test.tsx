import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, parseErrorPayload } from "../shared/api/client";
import i18n from "../shared/i18n";
import { renderWithProviders } from "./renderWithProviders";
import { LoginPage } from "../features/auth/LoginPage";
import { RegisterPage } from "../features/auth/RegisterPage";
import { TaskDetailPage } from "../features/contribute/TaskDetailPage";
import { MyContributionsPage } from "../features/my/MyContributionsPage";
import { ReviewPage } from "../features/review/ReviewPage";

const throttled = () =>
  parseErrorPayload(429, {
    detail: "Request was throttled. Expected available in 840 seconds.",
    code: "throttled",
    params: { detail: { retry_after: 840, minutes: 14 } },
  });

describe("request limit messages (TIL-42)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api.auth, "csrf").mockResolvedValue(undefined);
  });

  afterEach(async () => {
    await i18n.changeLanguage("ru");
  });

  it("says when to try again and keeps the sign-in form filled", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.auth, "login").mockRejectedValueOnce(throttled());
    renderWithProviders(<LoginPage />, { route: "/login", path: "/login" });

    await user.type(screen.getByLabelText(/Имя пользователя/i), "aru");
    await user.type(screen.getByLabelText(/Пароль/i), "secret");
    await user.click(screen.getByRole("button", { name: /Войти/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByLabelText(/Имя пользователя/i)).toHaveValue("aru");

    await i18n.changeLanguage("kk");
    expect(i18n.t("feedback.error.throttled", { minutes: 14 })).toContain("14 минуттан кейін");
  });

  it("shows the limit on the registration page and keeps the entered text", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.auth, "register").mockRejectedValueOnce(throttled());
    renderWithProviders(<RegisterPage />, { route: "/register", path: "/register" });

    await user.type(screen.getByLabelText(/Имя пользователя/i), "aru");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Зарегистрироваться/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByLabelText(/Имя пользователя/i)).toHaveValue("aru");
  });

  it("keeps a translation that was over the limit", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.tasks, "detail").mockResolvedValue({
      id: 10, type: "translation", domain: "it", text_ru: "Сервер", meaning: "", definition: "",
      created_at: "2026-04-01T10:00:00Z", variants: [], own_contribution: null,
    });
    vi.spyOn(api.tasks, "submitContribution").mockRejectedValueOnce(throttled());
    renderWithProviders(<TaskDetailPage />, { route: "/tasks/10", path: "/tasks/:id" });

    await user.type(await screen.findByRole("textbox"), "Қазақша мәтін");
    await user.click(screen.getByRole("button", { name: "Отправить перевод" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByRole("textbox")).toHaveValue("Қазақша мәтін");
  });

  it("keeps a new version that was over the limit", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contributions, "me").mockResolvedValue([
      {
        id: 1, task_id: 101, task_type: "translation", domain: "it", text_ru: "Сервер", meaning: "",
        created_at: "2026-04-01T09:00:00Z",
        versions: [{ id: 11, number: 1, text_kk: "Сервер", status: "needs_edit",
          decision_reasons: [], created_at: "2026-04-01T09:00:00Z" }],
      },
    ]);
    vi.spyOn(api.contributions, "submitVersion").mockRejectedValueOnce(throttled());
    renderWithProviders(<MyContributionsPage />, { route: "/my", path: "/my" });

    await user.type(await screen.findByRole("textbox"), "Жаңа мәтін");
    await user.click(screen.getByRole("button", { name: "Отправить новую версию" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByRole("textbox")).toHaveValue("Жаңа мәтін");
  });

  it("keeps a review that was over the limit", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.reviews, "queue").mockResolvedValue([
      { id: 301, number: 1, text_kk: "Сервер", task_type: "translation", domain: "it",
        text_ru: "Сервер", meaning: "", definition: "" },
    ]);
    vi.spyOn(api.reviews, "myStats").mockResolvedValue({
      weight: "1.00", matched_votes: 0, finalized_votes: 0, match_share: null,
    });
    vi.spyOn(api.reviews, "submit").mockRejectedValueOnce(throttled());
    renderWithProviders(<ReviewPage />, {
      route: "/review", path: "/review",
      user: { id: 2, username: "dana", email: "dana@example.com", display_name: "Dana",
        role: "reviewer", accepted_terms: true, accepted_terms_version: "1.0" },
    });

    await user.click(await screen.findByRole("radio", { name: /Отклонить/i }));
    await user.click(screen.getByRole("radio", { name: "Другое" }));
    await user.type(screen.getByRole("textbox"), "Қате термин");
    await user.click(screen.getByRole("button", { name: "Отправить решение" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByRole("textbox")).toHaveValue("Қате термин");
    expect(screen.getByRole("radio", { name: /Отклонить/i })).toBeChecked();
  });
});
