import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from "@/lib/api";
const mockApi = vi.mocked(api);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("chat utilities", () => {
  it("fetchConversations calls api.get", async () => {
    mockApi.get.mockResolvedValue([]);
    const { fetchConversations } = await import("@/lib/chat");
    const result = await fetchConversations();
    expect(mockApi.get).toHaveBeenCalledWith("/chat/conversations");
    expect(result).toEqual([]);
  });

  it("fetchMessages builds correct URL with query params", async () => {
    mockApi.get.mockResolvedValue([]);
    const { fetchMessages } = await import("@/lib/chat");
    const result = await fetchMessages("conv1");
    expect(mockApi.get).toHaveBeenCalledWith("/chat/conversations/conv1/messages?limit=50");
    expect(result).toEqual({ messages: [], has_more: false });
  });

  it("fetchMessages with before param", async () => {
    mockApi.get.mockResolvedValue([]);
    const { fetchMessages } = await import("@/lib/chat");
    await fetchMessages("conv1", "2024-01-01");
    expect(mockApi.get).toHaveBeenCalledWith(
      "/chat/conversations/conv1/messages?limit=50&before=2024-01-01"
    );
  });

  it("sendMessage posts to correct endpoint", async () => {
    mockApi.post.mockResolvedValue({ id: "msg1", content: "hi" });
    const { sendMessage } = await import("@/lib/chat");
    const result = await sendMessage("conv1", "hi");
    expect(mockApi.post).toHaveBeenCalledWith(
      "/chat/conversations/conv1/messages",
      { content: "hi" }
    );
    expect(result).toEqual({ id: "msg1", content: "hi" });
  });

  it("checkBidConversation calls api.get", async () => {
    mockApi.get.mockResolvedValue({ expression_id: "exp1" });
    const { checkBidConversation } = await import("@/lib/chat");
    const result = await checkBidConversation("bid1");
    expect(mockApi.get).toHaveBeenCalledWith("/chat/conversations/by-bid/bid1");
    expect(result).toEqual({ expression_id: "exp1" });
  });

  it("fetchConversation calls api.get with expression id", async () => {
    mockApi.get.mockResolvedValue({
      expression_id: "exp1",
      bid_id: "bid1",
      commodity: "turmeric",
    });
    const { fetchConversation } = await import("@/lib/chat");
    const result = await fetchConversation("exp1");
    expect(mockApi.get).toHaveBeenCalledWith("/chat/conversations/by-expression/exp1");
    expect(result?.expression_id).toBe("exp1");
  });
});
