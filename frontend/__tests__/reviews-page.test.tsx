import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const replaceMock = vi.fn();

vi.mock("@/components/navigation/useNavigationRouter", () => ({
  useNavigationRouter: () => ({ replace: replaceMock }),
}));

let mockAuth: { user: unknown; loading: boolean };

vi.mock("@/lib/auth", () => ({
  useAuth: () => mockAuth,
}));

vi.mock("@/lib/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));

import { api } from "@/lib/api";
import ReviewsPage from "@/app/[locale]/reviews/page";

const REVIEW_4 = {
  id: "95f6f98a-9659-462d-91f8-6a06b7d66820",
  overall_rating: 4,
  comment: "Smooth bids",
  created_at: "2026-10-21T10:00:00.000000Z",
  updated_at: "2026-10-21T10:00:00.000000Z",
};

beforeEach(() => {
  mockAuth = { user: { role: "farmer" }, loading: false };
  vi.mocked(api.get).mockReset();
  vi.mocked(api.get).mockResolvedValue({ review: null });
  vi.mocked(api.post).mockReset();
});

describe("ReviewsPage — rate the app", () => {
  it("renders the rating form for a signed-in user", async () => {
    render(<ReviewsPage />);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /rate/i })).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Submit rating" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rate 5 stars" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rate 1 star" })).toBeTruthy();
  });

  it("redirects an anonymous visitor home", async () => {
    mockAuth = { user: null, loading: false };
    render(<ReviewsPage />);
    await waitFor(() => {
      expect(replaceMock).toHaveBeenCalledWith("/");
    });
  });

  it("submits the chosen rating with an optional trimmed comment", async () => {
    vi.mocked(api.post).mockResolvedValue({
      created: true,
      review: { ...REVIEW_4, overall_rating: 5, comment: "Great" },
    });
    render(<ReviewsPage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rate 5 stars" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Rate 5 stars" }));

    const textarea = screen.getByLabelText(/anything you want to tell us/i);
    fireEvent.change(textarea, { target: { value: "  Great app  " } });

    fireEvent.click(screen.getByRole("button", { name: "Submit rating" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/reviews", {
        overall_rating: 5,
        comment: "Great app",
      });
    });
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("shows Update review and pre-fills a saved rating", async () => {
    vi.mocked(api.get).mockResolvedValue({ review: REVIEW_4 });
    render(<ReviewsPage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Update review" })).toBeTruthy();
    });
    expect(screen.getByLabelText(/anything you want to tell us/i)).toHaveValue("Smooth bids");
    // The live label confirms the loaded rating is active.
    expect(screen.getByText("Very good")).toBeTruthy();
  });

  it("surfaces the API error when the submission fails", async () => {
    vi.mocked(api.post).mockRejectedValue(new Error("Too many requests. Please try again later."));
    render(<ReviewsPage />);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Rate 3 stars" })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Rate 3 stars" }));
    fireEvent.click(screen.getByRole("button", { name: "Submit rating" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("Too many requests");
    });
  });

  it("shows the loading state while auth resolves", () => {
    mockAuth = { user: null, loading: true };
    const { container } = render(<ReviewsPage />);
    expect(container.querySelector(".animate-pulse")).toBeTruthy();
  });
});
