"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { usePathname } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { MessageSquare, Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { fetchConversations } from "@/lib/chat";
import { onSocketEvent } from "@/lib/socket";
import { cn } from "@/components/ui/utils";
import { ConversationRow } from "./ConversationRow";
import type { ConversationData } from "@/lib/chat";

export function ChatInbox() {
  const { user } = useAuth();
  const router = useNavigationRouter();
  const pathname = usePathname();
  const locale = pathname.split("/")[1] || "en";
  const [conversations, setConversations] = useState<ConversationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  // The socket handler needs to know whether a conversation is already on
  // screen without reaching into a state updater (a fetch inside an updater
  // is a side effect during a render phase React may run twice).
  const conversationsRef = useRef<ConversationData[]>([]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  const load = useCallback(async () => {
    try {
      const data = await fetchConversations();
      setConversations(data);
      setError(null);
    } catch (err: any) {
      // A failed load is NOT an empty inbox. Saying so is the difference
      // between "you have no conversations" and "we could not load them".
      setError(err?.message || "Couldn't load your conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The effect body itself must not set state synchronously
    // (react-hooks/set-state-in-effect), so the load starts on the next
    // tick - and is cancelled if the component unmounts first.
    const t = window.setTimeout(() => {
      load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    const unsubMessage = onSocketEvent("chat_message", (data: any) => {
      const known = conversationsRef.current.some(
        (c) => c.expression_id === data.expression_id
      );
      if (!known) {
        // A conversation this user has not seen yet — the list is stale, so
        // fetch it again rather than ignoring the message.
        load();
        return;
      }
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.expression_id === data.expression_id);
        if (idx === -1) return prev;
        const updated = [...prev];
        const conv = { ...updated[idx] };
        const isUnread = data.receiver_id === user?.id;
        conv.last_message = data;
        conv.unread_count = isUnread ? conv.unread_count + 1 : conv.unread_count;
        conv.updated_at = data.created_at;
        updated[idx] = conv;
        updated.sort((a, b) => {
          if (!a.updated_at) return 1;
          if (!b.updated_at) return -1;
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        });
        return updated;
      });
    });

    const unsubOnline = onSocketEvent("user_online", (data: any) => {
      setOnlineUsers((prev) => new Set(prev).add(data.user_id));
    });

    const unsubOffline = onSocketEvent("user_offline", (data: any) => {
      setOnlineUsers((prev) => {
        const next = new Set(prev);
        next.delete(data.user_id);
        return next;
      });
    });

    return () => {
      unsubMessage();
      unsubOnline();
      unsubOffline();
    };
  }, [load, user?.id]);

  if (loading && conversations.length === 0) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error && conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center px-6">
        <div className="w-16 h-16 rounded-full bg-destructive/10 border border-destructive/30 flex items-center justify-center mb-4">
          <AlertCircle size={24} className="text-destructive" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-1">Couldn&apos;t load messages</h3>
        <p className="text-sm text-muted-foreground max-w-sm mb-6">{error}</p>
        <button
          onClick={() => load()}
          className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-brand-700 transition-all inline-flex items-center gap-2"
        >
          <RefreshCw size={15} /> Try again
        </button>
      </div>
    );
  }

  if (conversations.length === 0) {
    const isTrader = String(user?.role ?? "").toLowerCase() === "trader";
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center px-6">
        <div className="w-16 h-16 rounded-full bg-muted/30 border border-border flex items-center justify-center mb-4">
          <MessageSquare size={24} className="text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-1">No conversations yet</h3>
        {isTrader ? (
          <>
            <p className="text-sm text-muted-foreground max-w-xs mb-6">
              When a farmer expresses interest in one of your bids, the conversation appears here.
            </p>
            <button
              onClick={() => router.push(`/${locale}/bids`)}
              className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-brand-700 transition-all"
            >
              Manage your bids
            </button>
          </>
        ) : (
          <>
            <p className="text-sm text-muted-foreground max-w-xs mb-6">
              Express interest in a trader&apos;s bid to start a conversation
            </p>
            <button
              onClick={() => router.push(`/${locale}/marketplace`)}
              className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-brand-700 transition-all"
            >
              Browse Marketplace
            </button>
          </>
        )}
      </div>
    );
  }

  const unread = conversations.reduce((sum, c) => sum + c.unread_count, 0);

  return (
    <div className="flex flex-col">
      <div className="px-4 pb-3 pt-5 sm:px-6">
        <h1 className="text-[28px] font-semibold leading-tight text-foreground">Messages</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          {unread} unread in {conversations.length} conversations
        </p>
      </div>
      <div className="divide-y divide-border">
        {conversations.map((conv) => (
          <ConversationRow
            key={conv.expression_id}
            conversation={conv}
            online={onlineUsers.has(conv.other_user_id)}
            onOpen={() =>
              router.push(`/${locale}/messages/inbox/${conv.expression_id}`)
            }
          />
        ))}
      </div>
    </div>
  );
}
