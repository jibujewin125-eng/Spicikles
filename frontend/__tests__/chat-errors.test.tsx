import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const routerMock = {
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
  refresh: vi.fn(),
  prefetch: vi.fn(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
  usePathname: () => "/en/messages/inbox",
  useParams: () => ({}),
}));

vi.mock("next-intl", () => ({
  useLocale: () => "en",
}));

let mockAuth: { user: unknown; loading: boolean };

vi.mock("@/lib/auth", () => ({
  useAuth: () => mockAuth,
}));

/**
 * Regression tests for the silent failures in the chat UI.
 *
 * Every chat helper caught its own errors and returned an empty list, so a
 * request that 404'd, timed out or was rejected was indistinguishable from
 * "there is nothing here". The UI then said:
 *
 *   - the inbox:  "No conversations yet"
 *   - the thread: "No messages yet"
 *
 * A trader whose three messages were sitting unread was told the
 * conversation was empty, with no indication that anything had failed.
 * The failures are now carried to the UI, which reports them.
 */

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

beforeEach(() => {
  vi.resetModules();
  mockAuth = {
    user: { id: "user-1", name: "JEWIN JIBU", email: "trader@ispice.in", role: "trader" },
    loading: false,
  };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("chat failures are reported, not hidden", () => {
  it("shows an error in the inbox when the conversations cannot be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request) => {
        const u = typeof url === "string" ? url : url.toString();
        if (u.includes("/api/chat/conversations")) {
          // 500 is not a retriable status, so the failure surfaces at once.
          return jsonResponse({ detail: "Backend unavailable" }, 500);
        }
        return jsonResponse({}, 200);
      })
    );

    const { ChatInbox } = await import("@/components/chat/ChatInbox");
    render(<ChatInbox />);

    await waitFor(() => {
      expect(screen.getByText("Couldn't load messages")).toBeInTheDocument();
    });
    // The empty-state claim must NOT be shown alongside a failure.
    expect(screen.queryByText("No conversations yet")).not.toBeInTheDocument();
  });

  it("shows an error in the thread when the messages cannot be loaded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request) => {
        const u = typeof url === "string" ? url : url.toString();
        if (u.includes("/messages")) {
          return jsonResponse({ detail: "Conversation not found" }, 404);
        }
        return jsonResponse({}, 200);
      })
    );

    const { ChatThread } = await import("@/components/chat/ChatThread");
    render(
      <ChatThread expressionId="expr-1" userId="user-1" otherUserName="JEWIN JIBU" />
    );

    await waitFor(() => {
      expect(
        screen.getByText("Couldn't load this conversation")
      ).toBeInTheDocument();
    });
    // "No messages yet" claims nobody has written anything — the exact lie
    // that made the broken thread look like an empty conversation.
    expect(screen.queryByText("No messages yet")).not.toBeInTheDocument();
  });
});

describe("chat helpers reject instead of returning empty", () => {
  it("fetchConversations rejects with the server's message", async () => {
    const { fetchConversations } = await import("@/lib/chat");
    const { api } = await import("@/lib/api");
    vi.spyOn(api, "get").mockRejectedValue(
      Object.assign(new Error("Backend unavailable"), { status: 503 })
    );

    await expect(fetchConversations()).rejects.toThrow("Backend unavailable");
  });

  it("fetchMessages rejects instead of reporting an empty thread", async () => {
    const { fetchMessages } = await import("@/lib/chat");
    const { api } = await import("@/lib/api");
    vi.spyOn(api, "get").mockRejectedValue(
      Object.assign(new Error("Bid not found"), { status: 404 })
    );

    await expect(fetchMessages("expr-1")).rejects.toThrow("Bid not found");
  });

  it("checkBidConversation rejects so a failed lookup is not read as 'no conversation'", async () => {
    const { checkBidConversation } = await import("@/lib/chat");
    const { api } = await import("@/lib/api");
    vi.spyOn(api, "get").mockRejectedValue(
      Object.assign(new Error("Bid not found"), { status: 404 })
    );

    await expect(checkBidConversation("bid-1")).rejects.toThrow("Bid not found");
  });
});
