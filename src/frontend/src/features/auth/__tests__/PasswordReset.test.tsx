import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import "../../../shared/i18n";
import { routes } from "../../../app/router";
import { api, ApiError, parseErrorPayload } from "../../../shared/api/client";
import { AuthProvider } from "../AuthContext";

const LINK = "/reset-password#uid=MQ&token=abc-def";

function renderApp(route: string) {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider skipInitialFetch>
        <RouterProvider router={createMemoryRouter(routes, { initialEntries: [route] })} />
      </AuthProvider>
    </QueryClientProvider>
  );
  return queryClient;
}

async function fillPasswords(first: string, second = first) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/^Новый пароль/), first);
  await user.type(screen.getByLabelText(/^Повторите пароль/), second);
  await user.click(screen.getByRole("button", { name: "Сохранить пароль" }));
}

describe("password reset (TIL-39)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(api.auth, "csrf").mockResolvedValue(undefined);
    vi.spyOn(api.auth, "me").mockRejectedValue(new ApiError(403, "Forbidden"));
  });

  it("opens from the sign-in page with the keyboard and sends the link", async () => {
    const user = userEvent.setup();
    const request = vi.spyOn(api.auth, "requestPasswordReset").mockResolvedValue(undefined);
    renderApp("/login");

    const password = screen.getByLabelText(/^Пароль/);
    password.focus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Показать символы" })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(password).toHaveAttribute("type", "text");
    await user.tab();
    expect(screen.getByRole("link", { name: "Забыли пароль?" })).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.type(await screen.findByLabelText(/Электронная почта/), "aru@example.com{Enter}");

    expect(await screen.findByRole("status")).toHaveTextContent("Если эта почта зарегистрирована");
    expect(request).toHaveBeenCalledWith("aru@example.com");
  });

  it("shows the request limit and keeps the email", async () => {
    const user = userEvent.setup();
    vi.spyOn(api.auth, "requestPasswordReset").mockRejectedValue(
      parseErrorPayload(429, {
        detail: "Request was throttled.",
        code: "throttled",
        params: { detail: { retry_after: 840, minutes: 14 } },
      })
    );
    renderApp("/forgot-password");

    await user.type(screen.getByLabelText(/Электронная почта/), "aru@example.com{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent("через 14 мин.");
    expect(screen.getByLabelText(/Электронная почта/)).toHaveValue("aru@example.com");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("saves the new password and goes to the sign-in page", async () => {
    const confirm = vi.spyOn(api.auth, "confirmPasswordReset").mockResolvedValue(undefined);
    const queryClient = renderApp(LINK);
    queryClient.setQueryData(["private"], "data");

    await fillPasswords("Zhana-Qupiya-2027");

    expect(await screen.findByRole("status")).toHaveTextContent("Пароль изменён");
    expect(queryClient.getQueryData(["private"])).toBeUndefined();
    expect(screen.getByRole("heading", { name: "Вход в Tilqor" })).toBeInTheDocument();
    expect(confirm).toHaveBeenCalledWith({
      uid: "MQ", token: "abc-def", password: "Zhana-Qupiya-2027",
    });
  });

  it("does not send different passwords", async () => {
    const confirm = vi.spyOn(api.auth, "confirmPasswordReset").mockResolvedValue(undefined);
    renderApp(LINK);

    await fillPasswords("Zhana-Qupiya-2027", "Zhana-Qupiya-2028");

    expect(screen.getByRole("alert")).toHaveTextContent("Пароли не совпадают.");
    expect(confirm).not.toHaveBeenCalled();
  });

  it("translates the password rule errors", async () => {
    vi.spyOn(api.auth, "confirmPasswordReset").mockRejectedValue(
      parseErrorPayload(400, {
        password: ["Too short.", "Entirely numeric."],
        codes: { password: ["password_too_short", "password_entirely_numeric"] },
      })
    );
    renderApp(LINK);

    await fillPasswords("123");

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("не меньше 8 символов");
    expect(alert).toHaveTextContent("только из цифр");
  });

  it.each([
    { detail: "Invalid.", code: "reset_link_invalid" },
    { token: ["Too long."], codes: { token: ["max_length"] } },
    { uid: ["Too long."], codes: { uid: ["max_length"] } },
  ])("offers a new link when the server refuses the old one: %o", async (payload) => {
    vi.spyOn(api.auth, "confirmPasswordReset").mockRejectedValue(parseErrorPayload(400, payload));
    renderApp(LINK);

    await fillPasswords("Zhana-Qupiya-2027");

    expect(await screen.findByRole("alert")).toHaveTextContent("Ссылка недействительна");
    expect(screen.getByRole("link", { name: "Запросить новую ссылку" })).toHaveAttribute(
      "href", "/forgot-password"
    );
  });

  it("offers a new link when the address has no token", () => {
    renderApp("/reset-password");

    expect(screen.getByRole("alert")).toHaveTextContent("Ссылка недействительна");
    expect(screen.queryByLabelText(/^Новый пароль/)).not.toBeInTheDocument();
  });
});
