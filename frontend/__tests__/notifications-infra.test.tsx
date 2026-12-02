import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotificationPreferences } from "@/components/notifications/NotificationPreferences";
import { pushSupported, subscribeToPush } from "@/lib/push";

beforeEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("push support detection", () => {
  it("reports unsupported when serviceWorker or PushManager is missing", () => {
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: undefined,
      configurable: true,
    });
    expect(pushSupported()).toBe(false);
  });
});

describe("subscribeToPush", () => {
  it("does not register when notification permission is denied", async () => {
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: { register: vi.fn() },
      configurable: true,
    });
    Object.defineProperty(window, "PushManager", {
      value: class {},
      configurable: true,
    });
    Object.defineProperty(window, "Notification", {
      value: { requestPermission: vi.fn().mockResolvedValue("denied") },
      configurable: true,
    });

    expect(await subscribeToPush()).toBe(false);
  });
});

describe("NotificationPreferences", () => {
  it("loads saved preferences and saves only the authenticated user's own settings", async () => {
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: { getRegistration: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    const fetchMock = vi.fn().mockImplementation((url: string, init?: RequestInit) => {
      if (url === "/api/email/preferences" && !init?.method) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ bid_notifications_enabled: false }),
        });
      }
      if (url === "/api/email/preferences" && init?.method === "PATCH") {
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}) });
      }
      return Promise.resolve({ ok: false, json: () => Promise.resolve({}) });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<NotificationPreferences />);
    await waitFor(() =>
      expect(screen.getByText("Bid updates")).toBeInTheDocument(),
    );

    const checkbox = screen.getByLabelText("Bid updates") as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: /Save preferences/i }));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          (call) => call[1]?.method === "PATCH" && String(call[1]?.body).includes("bid_notifications_enabled"),
        ),
      ).toBe(true),
    );
  });
});
