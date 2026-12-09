import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import ErrorBoundary from "@/components/ui/errorboundary";
import { DownloadButton } from "@/components/ui/DownloadButton";
import { OnlineStatusGuard } from "@/components/layout/OnlineStatusGuard";
import { StatusScreen } from "@/components/ui/StatusScreen";
import { TransferPanel } from "@/components/ui/TransferPanel";

let online = true;

Object.defineProperty(window.navigator, "onLine", {
  configurable: true,
  get: () => online,
});

function setOnline(value: boolean) {
  online = value;
}

beforeEach(() => {
  setOnline(true);
});

afterEach(() => {
  setOnline(true);
  vi.restoreAllMocks();
});

describe("StatusScreen", () => {
  it("renders the real Spicikles lockup and a single clear action", () => {
    render(<StatusScreen kind="not-found" />);

    expect(screen.getByRole("img", { name: "Spicikles" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Page not found" }),
    ).toBeInTheDocument();
  });

  it("announces an indeterminate transfer without inventing a percentage", () => {
    render(
      <StatusScreen
        kind="uploading"
        progressLabel="Uploading photo"
        showBrand={false}
      />,
    );

    const bar = screen.getByRole("progressbar", { name: "Uploading photo" });
    expect(bar).not.toHaveAttribute("aria-valuenow");
    expect(bar).toHaveAttribute("aria-valuetext", "In progress");
  });

  it("reports measured download progress", () => {
    render(
      <StatusScreen
        kind="downloading"
        progress={42}
        progressLabel="Preparing export"
        showBrand={false}
      />,
    );

    const bar = screen.getByRole("progressbar", { name: "Preparing export" });
    expect(bar).toHaveAttribute("aria-valuenow", "42");
    expect(bar).toHaveAttribute("aria-valuetext", "42 percent");
  });
});

describe("OnlineStatusGuard", () => {
  it("covers the page while offline and lifts on reconnect", async () => {
    setOnline(false);
    render(<OnlineStatusGuard />);

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("You're offline"),
    );

    setOnline(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument(),
    );
  });

  it("tells the person they are still offline when retry cannot reconnect", async () => {
    setOnline(false);
    render(<OnlineStatusGuard />);

    await userEvent.click(
      await screen.findByRole("button", { name: "Try again" }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Still offline");
  });
});

describe("TransferPanel", () => {
  it("keeps the server's upload failure and offers a retry", async () => {
    const onRetry = vi.fn();
    render(
      <TransferPanel
        kind="uploading"
        state="error"
        description="Image storage is unreachable"
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Image storage is unreachable",
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("DownloadButton", () => {
  it("shows a download state, then closes on Done", async () => {
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:test"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      blob: async () => new Blob(["{}"], { type: "application/json" }),
    });

    render(
      <DownloadButton
        url="/api/admin/users/user_abc/export"
        fileName="account-user_abc.json"
        label="Export record"
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Export record" }),
    );

    expect(await screen.findByText("Download ready")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Done" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("keeps the export failure and offers a retry", async () => {
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      text: async () =>
        JSON.stringify({ detail: "Export service is unavailable" }),
    });

    render(
      <DownloadButton
        url="/api/admin/users/user_abc/export"
        fileName="account-user_abc.json"
        label="Export record"
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Export record" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Export service is unavailable",
    );
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});

describe("ErrorBoundary", () => {
  it("never puts a raw exception message on the screen", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    function Explode(): never {
      throw new Error("postgres password=super-secret");
    }

    render(
      <ErrorBoundary>
        <Explode />
      </ErrorBoundary>,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This section didn't load",
    );
    expect(screen.getByRole("alert")).not.toHaveTextContent("super-secret");
  });
});
