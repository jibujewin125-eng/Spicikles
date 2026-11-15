import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/**
 * A photo that fails to attach must not cost the trader their bid.
 *
 * The failure used to be thrown as if the whole submission had failed:
 * the modal stayed open over an error, the bid had in fact been
 * created, and pressing "Create Bid" again made a second one.
 */

vi.mock("@/lib/api", () => ({
  describeApiFailure: (body: unknown, status: number, fallback = "Request failed") => {
    if (body && typeof body === "object") {
      const detail = (body as { detail?: unknown }).detail;
      if (typeof detail === "string" && detail.trim()) return detail;
      if (detail && typeof detail === "object") {
        const inner = detail as { detail?: unknown; code?: unknown };
        if (typeof inner.detail === "string") return inner.detail;
        if (typeof inner.code === "string") return inner.code;
      }
    }
    return `${fallback} (HTTP ${status})`;
  },
}));

import { CreateBidModal } from "@/components/dashboard/CreateBidModal";

const JPEG = new File([new Uint8Array([255, 216, 255, 224])], "a.jpg", {
  type: "image/jpeg",
});

function mockFetchSequence(responses: { ok: boolean; status: number; body: string }[]) {
  const spy = vi.fn();
  for (const response of responses) {
    spy.mockResolvedValueOnce({
      ok: response.ok,
      status: response.status,
      text: async () => response.body,
      json: async () => JSON.parse(response.body),
    });
  }
  (globalThis as any).fetch = spy;
  return spy;
}

async function submitWithAPhoto() {
  await userEvent.type(screen.getByLabelText(/Bid Price/i), "615");
  await userEvent.upload(screen.getByLabelText("Product Photo (optional)"), JPEG);
  await userEvent.click(screen.getByRole("button", { name: /Create Bid/i }));
}

describe("CreateBidModal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the bid and reports the photo when the upload fails", async () => {
    mockFetchSequence([
      {
        ok: true,
        status: 200,
        body: JSON.stringify({ public_id: "bid0000000000000", commodity: "cardamom" }),
      },
      {
        ok: false,
        status: 502,
        body: JSON.stringify({
          detail: { detail: "Image storage is not available on this server", code: "STORAGE_UNAVAILABLE" },
        }),
      },
    ]);
    const onCreated = vi.fn();
    const onWarning = vi.fn();
    const onClose = vi.fn();

    render(<CreateBidModal open onClose={onClose} onCreated={onCreated} onWarning={onWarning} />);
    await submitWithAPhoto();

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onWarning).toHaveBeenCalledWith(
      expect.stringContaining("Your bid was created, but the photo was not attached"),
    );
    // The modal closes: the bid exists, so keeping the form open would
    // invite a second bid.
    expect(onClose).toHaveBeenCalled();
  });

  it("says nothing when the photo goes up", async () => {
    mockFetchSequence([
      {
        ok: true,
        status: 200,
        body: JSON.stringify({ public_id: "bid0000000000000", commodity: "cardamom" }),
      },
      {
        ok: true,
        status: 200,
        body: JSON.stringify({ public_id: "bid0000000000000", image_url: "/uploads/listings/x.jpg" }),
      },
    ]);
    const onCreated = vi.fn();
    const onWarning = vi.fn();

    render(<CreateBidModal open onClose={vi.fn()} onCreated={onCreated} onWarning={onWarning} />);
    await submitWithAPhoto();

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated).toHaveBeenCalledWith(
      expect.objectContaining({ image_url: "/uploads/listings/x.jpg" }),
    );
    expect(onWarning).not.toHaveBeenCalled();
  });

  it("reports a bid that was not created at all", async () => {
    mockFetchSequence([
      {
        ok: false,
        status: 400,
        body: JSON.stringify({ detail: { detail: "Bid price must be positive", code: "INVALID_PRICE" } }),
      },
    ]);
    const onCreated = vi.fn();
    const onWarning = vi.fn();

    render(<CreateBidModal open onClose={vi.fn()} onCreated={onCreated} onWarning={onWarning} />);
    await submitWithAPhoto();

    await waitFor(() =>
      expect(screen.getByText(/Bid price must be positive/i)).toBeInTheDocument(),
    );
    expect(onCreated).not.toHaveBeenCalled();
    expect(onWarning).not.toHaveBeenCalled();
  });
});
