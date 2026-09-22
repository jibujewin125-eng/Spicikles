import { api } from "./api";

export interface MessageData {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  receiver_id: string;
  expression_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
  status?: "sending" | "sent" | "read";
}

export interface ConversationData {
  expression_id: string;
  bid_id: string;
  commodity: string;
  other_user_id: string;
  other_user_name: string;
  other_user_role: string;
  last_message: MessageData | null;
  unread_count: number;
  updated_at: string | null;
}

export async function fetchConversations(): Promise<ConversationData[]> {
  try {
    const data = await api.get<ConversationData[]>("/chat/conversations");
    return data;
  } catch {
    return [];
  }
}

export async function fetchMessages(
  expressionId: string,
  before?: string
): Promise<{ messages: MessageData[]; has_more: boolean }> {
  try {
    let url = `/chat/conversations/${expressionId}/messages?limit=50`;
    if (before) url += `&before=${encodeURIComponent(before)}`;
    const messages = await api.get<MessageData[]>(url);
    return { messages, has_more: messages.length >= 50 };
  } catch {
    return { messages: [], has_more: false };
  }
}

export async function sendMessage(
  expressionId: string,
  content: string
): Promise<MessageData> {
  return await api.post<MessageData>(
    `/chat/conversations/${expressionId}/messages`,
    { content }
  );
}

export async function checkBidConversation(
  bidId: string
): Promise<{ expression_id: string | null }> {
  try {
    return await api.get<{ expression_id: string | null }>(`/chat/conversations/by-bid/${bidId}`);
  } catch {
    return { expression_id: null };
  }
}

export async function expressInterest(
  bidId: string,
  yieldQtyKg: number
): Promise<{ expression_id: string } | null> {
  try {
    const data = await api.post<{ expression_id: string }>(
      "/traders/bids/express",
      { trader_bid_id: bidId, yield_qty_kg: yieldQtyKg }
    );
    return { expression_id: data.expression_id };
  } catch {
    return null;
  }
}

export async function startConversation(
  bidId: string,
  yieldQtyKg: number = 100
): Promise<string | null> {
  const existing = await checkBidConversation(bidId);
  if (existing.expression_id) return existing.expression_id;

  const created = await expressInterest(bidId, yieldQtyKg);
  if (created) return created.expression_id;

  return null;
}

export async function fetchConversation(
  expressionId: string
): Promise<ConversationData | null> {
  try {
    const data = await api.get<Record<string, unknown>>(
      `/chat/conversations/by-expression/${expressionId}`
    );
    return {
      expression_id: data.expression_id as string,
      bid_id: data.bid_id as string,
      commodity: data.commodity as string,
      other_user_id: data.other_user_id as string,
      other_user_name: data.other_user_name as string,
      other_user_role: data.other_user_role as string,
      last_message: null,
      unread_count: 0,
      updated_at: null,
    };
  } catch {
    return null;
  }
}
