import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

let mockPathname = "/en/dashboard";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/lib/api", () => ({
  api: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock("lucide-react", () => ({
  CheckCircle2: () => <span data-testid="icon-check" />,
  KeyRound: () => <span data-testid="icon-key" />,
  LifeBuoy: () => <span data-testid="icon-lifebuoy" />,
  Loader2: () => <span data-testid="icon-loader" />,
  Lock: () => <span data-testid="icon-lock" />,
  MessageSquare: () => <span data-testid="icon-message" />,
  Send: () => <span data-testid="icon-send" />,
  ShieldCheck: () => <span data-testid="icon-shield" />,
  X: () => <span data-testid="icon-x" />,
}));

let mockAuth: { user: unknown; loading: boolean };

vi.mock("@/lib/auth", () => ({
  useAuth: () => mockAuth,
}));

import { api } from "@/lib/api";
import { HelpWidget } from "@/components/HelpWidget";

const EMAIL_INPUT = "you@example.com";
const MESSAGE_INPUT = "Describe what happened so admins can help…";

function openPanel() {
  fireEvent.click(screen.getByRole("button", { name: "Get help" }));
}

beforeEach(() => {
  mockPathname = "/en/dashboard";
  mockAuth = { user: null, loading: false };
  vi.mocked(api.post).mockReset();
  vi.mocked(api.get).mockReset();
});

describe("HelpWidget", () => {
  it("shows a launcher on dashboard pages", () => {
    render(<HelpWidget />);
    expect(screen.getByRole("button", { name: "Get help" })).toBeTruthy();
  });

  it("shows a launcher on the login page — users who cannot sign in need it", () => {
    mockPathname = "/en/login";
    render(<HelpWidget />);
    expect(screen.getByRole("button", { name: "Get help" })).toBeTruthy();
  });

  it("shows a launcher on the landing page", () => {
    mockPathname = "/en";
    render(<HelpWidget />);
    expect(screen.getByRole("button", { name: "Get help" })).toBeTruthy();
  });

  it("is not rendered in the admin console", () => {
    mockPathname = "/en/admin/users";
    render(<HelpWidget />);
    expect(screen.queryByRole("button", { name: "Get help" })).toBeNull();
  });

  it("is not rendered on locale-less admin routes (the runtime strips /en)", () => {
    mockPathname = "/admin/users";
    render(<HelpWidget />);
    expect(screen.queryByRole("button", { name: "Get help" })).toBeNull();
  });

  it("is not rendered on the admin dashboard rewrite of deep admin pages", () => {
    mockPathname = "/admin/support";
    render(<HelpWidget />);
    expect(screen.queryByRole("button", { name: "Get help" })).toBeNull();
  });

  it("opens a panel with the four topic chips", () => {
    render(<HelpWidget />);
    openPanel();

    const dialog = screen.getByRole("dialog", { name: "Help and support" });
    expect(dialog).toBeTruthy();
    expect(screen.getByText("I can't sign in to my account")).toBeTruthy();
    expect(screen.getByText("I lost my app data")).toBeTruthy();
    expect(screen.getByText("My 2FA / recovery code isn't working")).toBeTruthy();
    expect(screen.getByText("Problem with a listing or trade")).toBeTruthy();
  });

  it("keeps send disabled until a message and a valid email exist", () => {
    render(<HelpWidget />);
    openPanel();

    const send = screen.getByRole("button", { name: /Send message/ });
    expect((send as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "I cannot log in anymore" } });
    expect((send as HTMLButtonElement).disabled).toBe(false);
  });

  it("posts the ticket and shows the rising success copy with the email", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ status: "ok", ticket_id: "t-1" });

    render(<HelpWidget />);
    openPanel();

    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "I cannot log in anymore" } });
    fireEvent.click(screen.getByRole("button", { name: /Send message/ }));

    await waitFor(() => expect(screen.getByText("Message forwarded successfully")).toBeTruthy());
    expect(api.post).toHaveBeenCalledWith(
      "/help/submit",
      expect.objectContaining({
        topic: "other",
        message: "I cannot log in anymore",
        email: "farmer@spice.in",
      }),
    );
    expect(screen.getByText("farmer@spice.in")).toBeTruthy();
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("passes the chosen chip as the topic", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ status: "ok", ticket_id: "t-2" });

    render(<HelpWidget />);
    openPanel();

    fireEvent.click(screen.getByText("I can't sign in to my account"));
    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "wrong password every time" } });
    fireEvent.click(screen.getByRole("button", { name: /Send message/ }));

    await waitFor(() => expect(api.post).toHaveBeenCalled());
    expect(api.post).toHaveBeenCalledWith(
      "/help/submit",
      expect.objectContaining({ topic: "cannot_sign_in" }),
    );
  });

  it("allows closing the success view and offers the 2FA check-in", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ status: "ok", ticket_id: "t-3" });

    render(<HelpWidget />);
    openPanel();

    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "lost app data" } });
    fireEvent.click(screen.getByRole("button", { name: /Send message/ }));

    await waitFor(() => expect(screen.getByText("Message forwarded successfully")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Check for a reply/ }));

    expect(screen.getByText("Unlock your replies")).toBeTruthy();
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("farmer@spice.in");
    expect(screen.getByPlaceholderText("000000")).toBeTruthy();
  });

  it("unlocks threads with an authenticator code and shows admin replies", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ status: "ok", ticket_id: "t-4" })
      .mockResolvedValueOnce({
        account_name: "Farmer",
        tickets: [
          {
            id: "t-4",
            topic: "cannot_sign_in",
            message: "wrong password every time",
            status: "answered",
            created_at: "2026-10-17T10:00:00Z",
            updated_at: "2026-10-17T11:00:00Z",
            replies: [
              { id: "r-1", body: "Use this recovery code to sign back in.", created_at: "2026-10-17T11:00:00Z", email_sent: true },
            ],
          },
        ],
      });

    render(<HelpWidget />);
    openPanel();

    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "wrong password every time" } });
    fireEvent.click(screen.getByRole("button", { name: /Send message/ }));

    await waitFor(() => expect(screen.getByText("Message forwarded successfully")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Check for a reply/ }));

    const unlock = screen.getByRole("button", { name: /Unlock replies/ });
    expect((unlock as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(screen.getByPlaceholderText("000000"), { target: { value: "555555" } });
    fireEvent.click(unlock);

    await waitFor(() => expect(screen.getByText("Admin replied")).toBeTruthy());
    expect(api.post).toHaveBeenLastCalledWith(
      "/help/threads/unlock",
      expect.objectContaining({ email: "farmer@spice.in", code: "555555" }),
    );
    expect(screen.getByText("Use this recovery code to sign back in.")).toBeTruthy();
  });

  it("the unlock gate refuses non-numeric codes", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ status: "ok", ticket_id: "t-5" });

    render(<HelpWidget />);
    openPanel();

    fireEvent.change(screen.getByPlaceholderText(EMAIL_INPUT), { target: { value: "farmer@spice.in" } });
    fireEvent.change(screen.getByPlaceholderText(MESSAGE_INPUT), { target: { value: "lost data" } });
    fireEvent.click(screen.getByRole("button", { name: /Send message/ }));

    await waitFor(() => expect(screen.getByText("Message forwarded successfully")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Check for a reply/ }));

    const codeField = screen.getByPlaceholderText("000000");
    fireEvent.change(codeField, { target: { value: "abc@@@" } });
    const unlock = screen.getByRole("button", { name: /Unlock replies/ });
    expect((unlock as HTMLButtonElement).disabled).toBe(true);
    expect(api.post).toHaveBeenCalledTimes(1);
  });

  it("prefills the email for signed-in users", () => {
    mockAuth = { user: { id: "u1", email: "signed@in.io", role: "farmer" }, loading: false };

    render(<HelpWidget />);
    openPanel();

    expect((screen.getByPlaceholderText(EMAIL_INPUT) as HTMLInputElement).value).toBe("signed@in.io");
    expect(screen.getByRole("button", { name: "View my support threads" })).toBeTruthy();
  });

  it("signed-in users can open their threads with the session alone", async () => {
    mockAuth = { user: { id: "u1", email: "signed@in.io", role: "farmer" }, loading: false };
    vi.mocked(api.get).mockResolvedValueOnce({
      email: "signed@in.io",
      tickets: [
        {
          id: "t-6",
          topic: "lost_data",
          message: "my rate history vanished",
          status: "open",
          created_at: "2026-10-17T09:00:00Z",
          updated_at: "2026-10-17T09:00:00Z",
          replies: [],
        },
      ],
    });

    render(<HelpWidget />);
    openPanel();

    fireEvent.click(screen.getByRole("button", { name: "View my support threads" }));

    await waitFor(() => expect(api.get).toHaveBeenCalledWith("/help/threads"));
    expect(screen.getByText("Admin will reply")).toBeTruthy();
    expect(screen.getByText("my rate history vanished")).toBeTruthy();
    expect(api.post).not.toHaveBeenCalled();
  });
});
