import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";

/**
 * The welcome screen's way in.
 *
 * The button has to lead to the application's own login page - the one
 * with the credentials form, Google sign-in and two-factor on it - and
 * it has to disappear for somebody who is already signed in, the way
 * the header's and the sidebar's sign-in links do.
 */

const mocks = vi.hoisted(() => ({ authStatus: "unauthenticated" }));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ authStatus: mocks.authStatus }),
}));

vi.mock("next/link", () => ({
  default: ({ children, href, onNavigate, ...props }: any) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

import { SignInAction } from "@/components/landing/SignInAction";

describe("SignInAction", () => {
  beforeEach(() => {
    mocks.authStatus = "unauthenticated";
  });

  it("sends a signed-out visitor to the application's login page", () => {
    render(<SignInAction locale="en" />);

    const link = screen.getByRole("link", { name: /sign in/i });
    expect(link.getAttribute("href")).toBe("/en/login");
  });

  it("keeps the locale in the path", () => {
    render(<SignInAction locale="ml" />);

    expect(screen.getByRole("link", { name: /sign in/i }).getAttribute("href")).toBe(
      "/ml/login",
    );
  });

  it("is not shown to somebody who is already signed in", () => {
    mocks.authStatus = "authenticated";
    const { container } = render(<SignInAction locale="en" />);

    expect(container.querySelector("a")).toBeNull();
  });

  it("is not shown while the session is still being resolved", () => {
    // The provider's own overlay covers the page while it resolves, so
    // the button never appears and then disappears.
    mocks.authStatus = "loading";
    const { container } = render(<SignInAction locale="en" />);

    expect(container.querySelector("a")).toBeNull();
  });
});
