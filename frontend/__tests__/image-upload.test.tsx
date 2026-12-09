import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ImageUpload } from "@/components/ui/ImageUpload";

/**
 * The upload error has to say something a person can act on.
 *
 * The API answers with three different shapes for `detail` - a plain
 * string, an object with `detail` and `code`, or a list for a 422 -
 * and a proxy failure answers with no JSON at all. All of them used to
 * collapse into a bare "Upload failed", which is how a deployment whose
 * SUPABASE_URL pointed at a host that does not resolve ended up looking
 * like an application bug.
 */

const PNG = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "a.png", {
  type: "image/png",
});

function mockFetch(response: { ok: boolean; status: number; body: string }) {
  const spy = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status,
    text: async () => response.body,
    json: async () => JSON.parse(response.body),
  });
  // The component only uses fetch's standard surface.
  (globalThis as any).fetch = spy;
  return spy;
}

async function chooseAndUpload() {
  await userEvent.upload(screen.getByLabelText("Upload image"), PNG);
  // The preview is produced by a FileReader, so the button that sends
  // the file only appears once that has run.
  const button = await screen.findByRole("button", { name: "Upload" });
  await userEvent.click(button);
}

describe("ImageUpload", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("reports the server's own message", async () => {
    mockFetch({
      ok: false,
      status: 502,
      body: JSON.stringify({
        detail: {
          detail: "Image storage is unreachable at no-such-project.supabase.co",
          code: "STORAGE_UNREACHABLE",
        },
      }),
    });

    render(<ImageUpload onUpload={vi.fn()} />);
    await chooseAndUpload();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Image storage is unreachable at no-such-project.supabase.co",
      ),
    );
  });

  it("reports a plain server message", async () => {
    mockFetch({
      ok: false,
      status: 500,
      body: JSON.stringify({
        detail: "Something went wrong. Please try again later.",
        code: "INTERNAL_ERROR",
      }),
    });

    render(<ImageUpload onUpload={vi.fn()} />);
    await chooseAndUpload();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Something went wrong. Please try again later.",
      ),
    );
  });

  it("reports the status when the server answers with no readable error", async () => {
    mockFetch({
      ok: false,
      status: 502,
      body: "<html><body>Bad Gateway</body></html>",
    });

    render(<ImageUpload onUpload={vi.fn()} />);
    await chooseAndUpload();

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Upload failed (HTTP 502)"),
    );
  });

  it("hands the stored url to its caller when the upload succeeds", async () => {
    mockFetch({
      ok: true,
      status: 200,
      body: JSON.stringify({
        url: "/uploads/avatars/user_abc.jpg",
        path: "avatars/user_abc.jpg",
        storage: "local",
      }),
    });
    const onUpload = vi.fn();

    render(<ImageUpload onUpload={onUpload} />);
    await chooseAndUpload();

    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith("/uploads/avatars/user_abc.jpg"),
    );
  });

  it("retries the same file after a failed upload", async () => {
    const spy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        text: async () => JSON.stringify({ detail: "Storage is unreachable" }),
        json: async () => JSON.parse(JSON.stringify({ detail: "Storage is unreachable" })),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            url: "/uploads/avatars/user_abc.jpg",
            path: "avatars/user_abc.jpg",
            storage: "local",
          }),
        json: async () =>
          JSON.parse(
            JSON.stringify({
              url: "/uploads/avatars/user_abc.jpg",
              path: "avatars/user_abc.jpg",
              storage: "local",
            }),
          ),
      });
    (globalThis as any).fetch = spy;
    const onUpload = vi.fn();

    render(<ImageUpload onUpload={onUpload} />);
    await chooseAndUpload();

    const retry = await screen.findByRole("button", { name: "Try again" });
    await userEvent.click(retry);

    await waitFor(() =>
      expect(onUpload).toHaveBeenCalledWith("/uploads/avatars/user_abc.jpg"),
    );
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("uploads to the avatar bucket", async () => {
    // There is one bucket, and the component does not get to choose it.
    mockFetch({
      ok: true,
      status: 200,
      body: JSON.stringify({
        url: "/uploads/avatars/user_abc.jpg",
        path: "avatars/user_abc.jpg",
        storage: "local",
      }),
    });

    render(<ImageUpload onUpload={vi.fn()} />);
    await chooseAndUpload();

    await waitFor(() => {
      const call = (globalThis as any).fetch.mock.calls[0];
      const body = call[1].body as FormData;
      expect(body.get("bucket")).toBe("avatars");
    });
  });
});
