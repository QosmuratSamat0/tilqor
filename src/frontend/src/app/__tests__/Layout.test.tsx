import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { AuthProvider } from "../../features/auth/AuthContext";
import { api, type CurrentUser, type QueueItem } from "../../shared/api/client";
import i18n, { setAppLanguage } from "../../shared/i18n";
import { makeContribution, makeUser } from "../../test/factories";
import { routes } from "../router";

function renderApp(user: CurrentUser | null, route = "/") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AuthProvider initialUser={user} skipInitialFetch>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: [route] })} />
      </AuthProvider>
    </QueryClientProvider>
  );
}

const menu = () => within(screen.getByRole("navigation", { name: "Разделы" }));
const labels = () => menu().getAllByRole("link").map((link) => link.textContent);

describe("Layout", () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await i18n.changeLanguage("ru");
    vi.spyOn(api.contributions, "me").mockResolvedValue([]);
    vi.spyOn(api.reviews, "queue").mockResolvedValue([]);
    vi.spyOn(api.practice, "today").mockRejectedValue(new Error("offline"));
    vi.spyOn(api.catalogue, "today").mockResolvedValue({
      date: "2026-11-04",
      word_of_the_day: null,
      top_words: [],
      connector_hints: [],
    });
    vi.spyOn(api.tasks, "list").mockResolvedValue({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });
  });

  it("shows a visitor the home page, language, sign-in and registration", async () => {
    renderApp(null);
    expect(screen.queryByRole("navigation", { name: "Разделы" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Как это будет по-казахски?"
    );
    expect(screen.getByRole("link", { name: "Войти" })).toHaveAttribute("href", "/login");
    expect(screen.getByRole("link", { name: "Регистрация" })).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Язык интерфейса" })).toBeInTheDocument();
    await waitFor(() => expect(api.catalogue.today).toHaveBeenCalled());
    expect(screen.queryByText("Топ терминов сообщества")).not.toBeInTheDocument();
    expect(api.contributions.me).not.toHaveBeenCalled();
    expect(api.reviews.queue).not.toHaveBeenCalled();
    expect(api.practice.today).not.toHaveBeenCalled();
  });

  it("opens another page at the top", async () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderApp(makeUser());
    scrollTo.mockClear();
    await userEvent.click(menu().getByRole("link", { name: "Задания" }));
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent("Задания");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("hides the review page from a participant and never requests the queue", async () => {
    renderApp(makeUser(), "/review");
    expect(labels()).toEqual(["Сегодня", "Задания", "Словарь", "Мой ковёр"]);
    expect(screen.getByText("Доступ только для проверяющих")).toBeInTheDocument();
    await waitFor(() => expect(api.contributions.me).toHaveBeenCalled());
    expect(api.reviews.queue).not.toHaveBeenCalled();
  });

  it.each(["reviewer", "moderator", "admin"] as const)(
    "shows «Проверка» and both counters to a %s",
    async (role) => {
      vi.mocked(api.reviews.queue).mockResolvedValue(
        Array.from({ length: 20 }, () => ({}) as QueueItem)
      );
      vi.mocked(api.contributions.me).mockResolvedValue([
        makeContribution(1, ["2026-01-01T07:00:00Z", "needs_edit"]),
        makeContribution(2, ["2026-01-01T07:00:00Z", "accepted"]),
      ]);
      renderApp(makeUser(role));
      expect(
        await menu().findByRole("link", { name: "Проверка, ожидает: 20+" })
      ).toHaveAttribute("href", "/review");
      expect(
        await menu().findByRole("link", { name: "Мой ковёр, ожидает: 1" })
      ).toHaveAttribute("href", "/my");
    }
  );

  it("hides counters that are zero or failed to load", async () => {
    vi.mocked(api.reviews.queue).mockRejectedValue(new Error("offline"));
    renderApp(makeUser("reviewer"));
    expect(await screen.findByText("Часть списка не загрузилась.")).toBeInTheDocument();
    expect(labels()).toEqual(["Сегодня", "Задания", "Проверка", "Словарь", "Мой ковёр"]);
  });

  it("opens the profile with name, role, language and sign-out", async () => {
    vi.spyOn(api.auth, "logout").mockResolvedValue(undefined);
    vi.spyOn(api.auth, "csrf").mockResolvedValue(undefined);
    renderApp(makeUser("moderator"));

    await userEvent.click(screen.getByRole("button", { name: /Arman/ }));
    let dialog = within(screen.getByRole("dialog", { name: "Arman" }));
    expect(dialog.getByText("Модератор")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Қазақша" }));
    expect(screen.getByRole("link", { name: "Бүгін" })).toBeInTheDocument();
    setAppLanguage("ru");

    dialog = within(await screen.findByRole("dialog", { name: "Arman" }));
    await userEvent.click(await dialog.findByRole("button", { name: "Выйти" }));
    expect(api.auth.logout).toHaveBeenCalled();
    expect(await screen.findByRole("link", { name: "Войти" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("updates the counter after a new version is sent", async () => {
    const date = "2026-01-01T07:00:00Z";
    vi.mocked(api.contributions.me).mockResolvedValue([
      makeContribution(1, [date, "needs_edit"]),
    ]);
    vi.spyOn(api.contributions, "submitVersion").mockImplementation(async () => {
      vi.mocked(api.contributions.me).mockResolvedValue([
        makeContribution(1, [date, "needs_edit"], [date, "submitted"]),
      ]);
      return { warnings: {} } as never;
    });
    renderApp(makeUser(), "/my");
    expect(await menu().findByRole("link", { name: /ожидает: 1/ })).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Исправленный вариант/), "Жаңа мәтін");
    await userEvent.click(screen.getByRole("button", { name: "Отправить новую версию" }));
    await waitFor(() =>
      expect(menu().queryByRole("link", { name: /ожидает/ })).not.toBeInTheDocument()
    );
  });
});
