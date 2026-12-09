import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

vi.mock("next/navigation", () => ({
  useParams: () => ({ locale: "en" }),
}));

import LocaleError from "@/app/[locale]/error";

describe("locale error boundary", () => {
  it("offers retry and home, and exposes only the safe digest", async () => {
    const retry = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    render(
      <LocaleError
        error={{ message: "postgres password=secret", digest: "ref_8F2C91A0" }}
        retry={retry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("alert")).toHaveTextContent("ref_8F2C91A0");
    expect(screen.getByRole("alert")).not.toHaveTextContent("postgres password");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("link", { name: "Go home" })).toHaveAttribute(
      "href",
      "/en",
    );
  });
});
