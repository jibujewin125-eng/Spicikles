import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

/**
 * The profile photo has to be SAVED, not just previewed.
 *
 * It used to be written to the profile only when "Save Changes" was
 * pressed, so an uploaded photo could be lost by navigating away - and
 * the toast said "Avatar updated" when nothing had been saved at all.
 */

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
  refreshUser: vi.fn(),
  // A stable account: the component reads it in an effect, so a fresh
  // object on every render would loop.
  user: { name: "A Farmer", role: "farmer", avatar_url: null, id: "u1" },
}));

vi.mock("@/lib/api", () => ({
  api: { get: mocks.get, patch: mocks.patch, delete: mocks.del },
  // The upload component reads a failure through this helper.
  describeApiFailure: vi.fn(() => "Upload failed"),
}));

vi.mock("@/lib/auth", () => ({
  useAuth: () => ({ user: mocks.user, refreshUser: mocks.refreshUser }),
}));

import ProfileSettings from "@/components/settings/ProfileSettings";

const PNG = new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "a.png", {
  type: "image/png",
});

function mockUpload(url: string) {
  const body = JSON.stringify({ url, path: "avatars/u_x.jpg", storage: "local" });
  // The component only uses fetch's standard surface.
  (globalThis as any).fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    text: async () => body,
    json: async () => JSON.parse(body),
  });
}

async function uploadAFile() {
  await userEvent.upload(screen.getByLabelText("Upload image"), PNG);
  const button = await screen.findByRole("button", { name: "Upload" });
  await userEvent.click(button);
}

describe("ProfileSettings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.patch.mockResolvedValue({});
    mocks.del.mockResolvedValue({});
    mocks.refreshUser.mockResolvedValue(undefined);
  });

  it("saves the photo to the profile as soon as the upload succeeds", async () => {
    mocks.get.mockResolvedValue({
      name: "A Farmer",
      email: "a@test.com",
      role: "farmer",
      avatar_url: null,
      created_at: "2026-01-01",
    });
    mockUpload("/uploads/avatars/u_x.jpg");

    render(<ProfileSettings />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    await uploadAFile();

    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith("/users/profile", {
        avatar_url: "/uploads/avatars/u_x.jpg",
      }),
    );
    expect(mocks.refreshUser).toHaveBeenCalled();
  });

  it("removes the replaced photo once the profile points at the new one", async () => {
    mocks.get.mockResolvedValue({
      name: "A Farmer",
      email: "a@test.com",
      role: "farmer",
      avatar_url: "/uploads/avatars/old.jpg",
      created_at: "2026-01-01",
    });
    mockUpload("/uploads/avatars/u_x.jpg");

    render(<ProfileSettings />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    await uploadAFile();

    await waitFor(() =>
      expect(mocks.del).toHaveBeenCalledWith(
        "/upload/image?url=%2Fuploads%2Favatars%2Fold.jpg&bucket=avatars",
      ),
    );
  });

  it("clears the photo from the profile when it is removed", async () => {
    mocks.get.mockResolvedValue({
      name: "A Farmer",
      email: "a@test.com",
      role: "farmer",
      avatar_url: "/uploads/avatars/old.jpg",
      created_at: "2026-01-01",
    });

    render(<ProfileSettings />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    await userEvent.click(await screen.findByRole("button", { name: "Remove avatar" }));

    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith("/users/profile", { avatar_url: null }),
    );
    await waitFor(() =>
      expect(mocks.del).toHaveBeenCalledWith(
        "/upload/image?url=%2Fuploads%2Favatars%2Fold.jpg&bucket=avatars",
      ),
    );
  });

  it("shows the photo the account already has", async () => {
    mocks.get.mockResolvedValue({
      name: "A Farmer",
      email: "a@test.com",
      role: "farmer",
      avatar_url: "/uploads/avatars/saved.jpg",
      created_at: "2026-01-01",
    });

    render(<ProfileSettings />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    const image = await screen.findByRole("img");
    expect(image).toHaveAttribute("src", "https://spicikles.onrender.com/uploads/avatars/saved.jpg");
  });

  it("leaves the name and email for the Save button", async () => {
    mocks.get.mockResolvedValue({
      name: "A Farmer",
      email: "a@test.com",
      role: "farmer",
      avatar_url: null,
      created_at: "2026-01-01",
    });

    render(<ProfileSettings />);
    await waitFor(() => expect(mocks.get).toHaveBeenCalled());

    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));

    await waitFor(() =>
      expect(mocks.patch).toHaveBeenCalledWith("/users/profile", {
        name: "A Farmer",
        email: "a@test.com",
      }),
    );
  });
});
