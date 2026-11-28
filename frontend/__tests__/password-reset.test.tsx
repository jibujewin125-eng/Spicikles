import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
  useLocale: () => "en",
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("@/components/navigation/TransitionLink", () => ({
  TransitionLink: ({ href, children, ...rest }: any) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/components/navigation/useNavigationRouter", () => ({
  useNavigationRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({
    login: vi.fn(),
    register: vi.fn(),
    login2FA: vi.fn(),
    loginRecovery: vi.fn(),
  }),
}));

vi.mock("@/lib/api", () => ({
  api: { post: vi.fn() },
}));

import { api } from "@/lib/api";
import ForgotPasswordPage from "@/app/[locale]/(auth)/forgot-password/page";
import ResetPasswordPage from "@/app/[locale]/(auth)/reset-password/page";
import RegisterPage from "@/app/[locale]/(auth)/register/page";
import LoginPage from "@/app/[locale]/(auth)/login/page";

const post = api.post as unknown as ReturnType<typeof vi.fn>;
const TOKEN = "a".repeat(43);

function setUrl(path: string) {
  window.history.replaceState(null, "", path);
}

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  setUrl("/en/login");
});

describe("forgot password page", () => {
  it("posts a normalized email and always shows the generic confirmation", async () => {
    post.mockResolvedValueOnce({ message: "whatever the server says" });
    render(<ForgotPasswordPage />);

    fireEvent.change(screen.getByLabelText("emailAddress"), {
      target: { value: "  Farmer@Example.com " },
    });
    fireEvent.click(screen.getByRole("button", { name: /sendResetLink/i }));

    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
    expect(post).toHaveBeenCalledWith("/auth/forgot-password", {
      email: "farmer@example.com",
    });
    expect(await screen.findByText("genericRequestSent")).toBeInTheDocument();
  });

  it("shows a generic message even when the request fails", async () => {
    post.mockRejectedValueOnce(new Error("account exists"));
    render(<ForgotPasswordPage />);
    fireEvent.change(screen.getByLabelText("emailAddress"), {
      target: { value: "nobody@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /sendResetLink/i }));

    expect(await screen.findByText("genericRequestSent")).toBeInTheDocument();
    expect(screen.queryByText("account exists")).not.toBeInTheDocument();
  });
});

describe("reset password page", () => {
  it("reads the token from the fragment, scrubs the URL and submits it once", async () => {
    setUrl(`/en/reset-password#token=${TOKEN}`);
    post.mockResolvedValueOnce({ message: "ok" });
    render(<ResetPasswordPage />);

    await waitFor(() => expect(window.location.hash).toBe(""));
    await waitFor(() => expect(screen.getByLabelText("newPassword")).toBeInTheDocument());
    expect(document.body.innerHTML).not.toContain(TOKEN);

    fireEvent.change(screen.getByLabelText("newPassword"), {
      target: { value: "FreshPass123!" },
    });
    fireEvent.change(screen.getByLabelText("confirmPassword"), {
      target: { value: "FreshPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Set new password/i }));

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith("/auth/reset-password", {
        token: TOKEN,
        new_password: "FreshPass123!",
        confirm_password: "FreshPass123!",
      }),
    );
    expect(await screen.findByText("resetSuccess")).toBeInTheDocument();
    expect(document.body.innerHTML).not.toContain(TOKEN);
  });

  it("does not consume or submit anything when the link has no token", async () => {
    setUrl("/en/reset-password");
    render(<ResetPasswordPage />);
    expect(await screen.findByText("invalidToken")).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it("shows the invalid-link state for a rejected token", async () => {
    setUrl(`/en/reset-password#token=${TOKEN}`);
    const error: any = new Error("invalid");
    error.code = "INVALID_OR_EXPIRED_TOKEN";
    post.mockRejectedValueOnce(error);
    render(<ResetPasswordPage />);

    await waitFor(() => expect(screen.getByLabelText("newPassword")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("newPassword"), {
      target: { value: "FreshPass123!" },
    });
    fireEvent.change(screen.getByLabelText("confirmPassword"), {
      target: { value: "FreshPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Set new password/i }));
    await waitFor(() => expect(post).toHaveBeenCalledTimes(1));

    expect(await screen.findByRole("link", { name: "requestAnotherLink" })).toBeInTheDocument();
    expect(screen.getAllByText("invalidToken").length).toBeGreaterThan(0);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("rejects mismatched passwords before calling the API", async () => {
    setUrl(`/en/reset-password#token=${TOKEN}`);
    render(<ResetPasswordPage />);
    await waitFor(() => expect(screen.getByLabelText("newPassword")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("newPassword"), {
      target: { value: "FreshPass123!" },
    });
    fireEvent.change(screen.getByLabelText("confirmPassword"), {
      target: { value: "OtherPass123!" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Set new password/i }));

    expect(screen.getAllByText("Passwords do not match").length).toBeGreaterThan(0);
    expect(post).not.toHaveBeenCalled();
  });
});

describe("auth entry points", () => {
  it("offers Forgot password? on both login and register", () => {
    const login = render(<LoginPage />);
    expect(login.container.querySelector('a[href="/en/forgot-password"]')).toBeTruthy();
    login.unmount();

    const register = render(<RegisterPage />);
    expect(register.container.querySelector('a[href="/en/forgot-password"]')).toBeTruthy();
  });
});
