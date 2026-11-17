import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { CloseDealButton } from "@/components/dashboard/CloseDealButton";

const mocks = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: mocks.toastError, success: mocks.toastSuccess },
}));

/**
 * Closing a deal takes a bid off the marketplace, so it asks first and
 * only then calls the server. A failed close must say so rather than
 * leaving the trader believing the bid has gone when it has not.
 */

function mockClose(response: { ok: boolean; status: number; body: unknown }) {
  const spy = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status,
    json: async () => response.body,
    text: async () => JSON.stringify(response.body),
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("CloseDealButton", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("asks for confirmation before anything is sent", async () => {
    const fetchSpy = mockClose({ ok: true, status: 200, body: {} });

    render(
      <CloseDealButton
        bidPublicId="bid0000000000000"
        expressionId="expr-1"
        farmerName="A Farmer"
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /close deal/i }));
    expect(screen.getByText("Close this deal?")).toBeTruthy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("closes the deal against the farmer's expression", async () => {
    const fetchSpy = mockClose({ ok: true, status: 200, body: {} });
    const onClosed = vi.fn();

    render(
      <CloseDealButton
        bidPublicId="bid0000000000000"
        expressionId="expr-1"
        farmerName="A Farmer"
        onClosed={onClosed}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /close deal/i }));
    await userEvent.click(
      screen.getByRole("button", { name: /confirm close/i }),
    );

    await waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledWith(
        "/api/traders/bids/bid0000000000000/close",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ expression_id: "expr-1" }),
        }),
      ),
    );
    await waitFor(() => expect(onClosed).toHaveBeenCalled());
  });

  it("does not report success when the server refused the close", async () => {
    mockClose({
      ok: false,
      status: 409,
      body: { detail: { detail: "This bid is already closed with another farmer." } },
    });
    const onClosed = vi.fn();

    render(
      <CloseDealButton
        bidPublicId="bid0000000000000"
        expressionId="expr-1"
        farmerName="A Farmer"
        onClosed={onClosed}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: /close deal/i }));
    await userEvent.click(
      screen.getByRole("button", { name: /confirm close/i }),
    );

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith(
        "This bid is already closed with another farmer.",
      ),
    );
    expect(onClosed).not.toHaveBeenCalled();
  });
});
