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
  const res = await fetch("/api/chat/conversations", { credentials: "include" });
  if (!res.ok) return [];
  return res.json();
}

export async function fetchMessages(
  expressionId: string,
  before?: string
): Promise<{ messages: MessageData[]; has_more: boolean }> {
  let url = `/api/chat/conversations/${expressionId}/messages?limit=50`;
  if (before) url += `&before=${encodeURIComponent(before)}`;
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) return { messages: [], has_more: false };
  const messages: MessageData[] = await res.json();
  return { messages, has_more: messages.length >= 50 };
}

export async function sendMessage(
  expressionId: string,
  content: string
): Promise<MessageData | null> {
  const res = await fetch(`/api/chat/conversations/${expressionId}/messages`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ content }),
  });
  if (!res.ok) return null;
  return res.json();
}

export async function checkBidConversation(
  bidId: string
): Promise<{ expression_id: string | null }> {
  const res = await fetch(`/api/chat/conversations/by-bid/${bidId}`, {
    credentials: "include",
  });
  if (!res.ok) return { expression_id: null };
  return res.json();
}

export async function expressInterest(
  bidId: string,
  yieldQtyKg: number
): Promise<{ expression_id: string } | null> {
  const res = await fetch("/api/traders/bids/express", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ trader_bid_id: bidId, yield_qty_kg: yieldQtyKg }),
  });
  if (!res.ok) return null;
  const data = await res.json();
  return { expression_id: data.expression_id };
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
  const res = await fetch(`/api/chat/conversations/by-expression/${expressionId}`, {
    credentials: "include",
  });
  if (!res.ok) return null;
  const data = await res.json();
  return {
    expression_id: data.expression_id,
    bid_id: data.bid_id,
    commodity: data.commodity,
    other_user_id: data.other_user_id,
    other_user_name: data.other_user_name,
    other_user_role: data.other_user_role,
    last_message: null,
    unread_count: 0,
    updated_at: null,
  };
}
