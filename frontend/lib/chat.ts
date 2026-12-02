import { api } from "./api";

export interface OfferData {
  price_per_kg: string;
  quantity_kg: string;
  pickup_place: string;
  note?: string | null;
}

export interface MessageData {
  id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  receiver_id: string;
  expression_id: string;
  content: string;
  message_type?: "text" | "offer";
  offer?: OfferData | null;
  offer_status?: "pending" | "accepted" | "countered" | "declined" | null;
  client_message_id?: string | null;
  is_read: boolean;
  created_at: string;
  edited_at?: string | null;
  deleted_at?: string | null;
  status?: "sending" | "sent" | "read";
}

export interface ConversationData {
  expression_id: string;
  bid_id: string;
  commodity: string;
  other_user_id: string;
  other_user_name: string;
  other_user_role: string;
  other_user_avatar_url?: string | null;
  other_user_location?: string | null;
  expression_status?: string;
  yield_qty_kg?: string;
  bid_price_per_kg?: string;
  last_message: MessageData | null;
  unread_count: number;
  updated_at: string | null;
}

/**
 * A chat request that failed.
 *
 * The chat helpers used to swallow every failure and hand back an empty
 * list. A request that 404'd, timed out or was rejected therefore looked
 * exactly like a conversation with no messages — which is how a trader
 * ended up staring at "No messages yet" while three unread messages sat in
 * the database. The failure is carried to the caller instead, so the UI can
 * say what went wrong.
 */
export class ChatRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ChatRequestError";
    this.status = status;
  }
}

function toChatError(err: unknown, fallback: string): ChatRequestError {
  if (err instanceof ChatRequestError) return err;
  const status = (err as { status?: number })?.status;
  const message = err instanceof Error && err.message ? err.message : fallback;
  return new ChatRequestError(message, status);
}

export async function fetchConversations(): Promise<ConversationData[]> {
  try {
    return await api.get<ConversationData[]>("/chat/conversations");
  } catch (err) {
    throw toChatError(err, "Couldn't load your conversations");
  }
}

export async function fetchMessages(
  expressionId: string,
  before?: string
): Promise<{ messages: MessageData[]; has_more: boolean }> {
  let url = `/chat/conversations/${expressionId}/messages?limit=50`;
  if (before) url += `&before=${encodeURIComponent(before)}`;
  try {
    const messages = await api.get<MessageData[]>(url);
    return { messages, has_more: messages.length >= 50 };
  } catch (err) {
    throw toChatError(err, "Couldn't load the messages");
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

/**
 * Find the conversation attached to a bid.
 *
 * Rejects when the request fails so the caller can tell "this bid has no
 * conversation yet" apart from "the lookup failed" — the two look identical
 * otherwise, and a failed lookup used to send the trader to an empty inbox.
 */
export async function checkBidConversation(
  bidId: string
): Promise<{ expression_id: string | null }> {
  try {
    return await api.get<{ expression_id: string | null }>(`/chat/conversations/by-bid/${bidId}`);
  } catch (err) {
    throw toChatError(err, "Couldn't find the conversation for this bid");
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
  } catch (err) {
    throw toChatError(err, "Couldn't express interest in this bid");
  }
}

/**
 * Open (or start) the conversation for a bid.
 *
 * Returns null when neither an existing conversation nor a new expression
 * could be established. The caller reports that to the user.
 */
export async function startConversation(
  bidId: string,
  yieldQtyKg: number = 100
): Promise<string | null> {
  try {
    const existing = await checkBidConversation(bidId);
    if (existing.expression_id) return existing.expression_id;

    const created = await expressInterest(bidId, yieldQtyKg);
    if (created) return created.expression_id;

    return null;
  } catch {
    return null;
  }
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
      other_user_avatar_url: data.other_user_avatar_url as string | null,
      other_user_location: data.other_user_location as string | null,
      expression_status: data.expression_status as string,
      yield_qty_kg: data.yield_qty_kg as string,
      bid_price_per_kg: data.bid_price_per_kg as string,
      last_message: null,
      unread_count: 0,
      updated_at: null,
    };
  } catch (err) {
    throw toChatError(err, "Couldn't load this conversation");
  }
}

export async function sendOffer(
  expressionId: string,
  payload: {
    price_per_kg: number;
    quantity_kg: number;
    pickup_place: string;
    note?: string;
    client_message_id?: string;
  }
): Promise<MessageData> {
  try {
    return await api.post<MessageData>(
      `/chat/conversations/${expressionId}/offers`,
      payload
    );
  } catch (err) {
    throw toChatError(err, "Couldn't send the offer");
  }
}

export async function respondToOffer(
  expressionId: string,
  offerId: string,
  decision: "accept" | "counter",
  counterPrice?: number
): Promise<{ status: string; expression_status: string; message: string }> {
  try {
    return await api.post(`/chat/conversations/${expressionId}/offers/${offerId}/respond`, {
      decision,
      counter_price_per_kg: decision === "counter" ? counterPrice : undefined,
    });
  } catch (err) {
    throw toChatError(err, "Couldn't respond to the offer");
  }
}
