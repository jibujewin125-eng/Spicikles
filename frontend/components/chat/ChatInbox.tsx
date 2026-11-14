"use client";

import { useState, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { MessageSquare, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { fetchConversations } from "@/lib/chat";
import { onSocketEvent } from "@/lib/socket";
import { cn } from "@/components/ui/utils";
import { OnlineIndicator } from "./OnlineIndicator";
import type { ConversationData } from "@/lib/chat";

function timeAgo(dateString: string): string {
  const now = new Date();
  const date = new Date(dateString);
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function commodityLabel(commodity: string): string {
  return commodity.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ChatInbox() {
  const { user } = useAuth();
  const router = useNavigationRouter();
  const pathname = usePathname();
  const locale = pathname.split("/")[1] || "en";
  const [conversations, setConversations] = useState<ConversationData[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    const data = await fetchConversations();
    setConversations(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    (async () => {
      const data = await fetchConversations();
      setConversations(data);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    const unsubMessage = onSocketEvent("chat_message", (data: any) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c.expression_id === data.expression_id);
        if (idx === -1) {
          load();
          return prev;
        }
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

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 size={24} className="animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="w-16 h-16 rounded-full bg-muted/30 border border-border flex items-center justify-center mb-4">
          <MessageSquare size={24} className="text-muted-foreground" />
        </div>
        <h3 className="text-lg font-semibold text-foreground mb-1">No conversations yet</h3>
        <p className="text-sm text-muted-foreground max-w-xs mb-6">
          Express interest in a trader&apos;s bid to start a conversation
        </p>
        <button
          onClick={() => router.push(`/${locale}/marketplace`)}
          className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl text-sm font-semibold hover:bg-brand-700 transition-all"
        >
          Browse Marketplace
        </button>
      </div>
    );
  }

  return (
    <div className="divide-y divide-border">
      {conversations.map((conv) => {
        const preview = conv.last_message?.content
          ? conv.last_message.content.length > 50
            ? conv.last_message.content.slice(0, 50) + "..."
            : conv.last_message.content
          : "No messages yet";

        const isOnline = onlineUsers.has(conv.other_user_id);

        return (
          <button
            key={conv.expression_id}
            onClick={() => router.push(`/${locale}/messages/inbox/${conv.expression_id}`)}
            className="w-full flex items-center gap-3 px-4 py-4 text-left hover:bg-muted/20 transition-colors active:bg-muted/30"
          >
            <div className="relative">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-accent to-accent-hover flex items-center justify-center text-white font-bold text-sm shrink-0">
                {conv.other_user_name.charAt(0).toUpperCase()}
              </div>
              <div className="absolute -bottom-0.5 -right-0.5">
                <OnlineIndicator isOnline={isOnline} size="sm" />
              </div>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-foreground truncate">
                  {conv.other_user_name}
                </span>
                {conv.updated_at && (
                  <span className="text-[11px] text-muted-foreground shrink-0">
                    {timeAgo(conv.updated_at)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-muted-foreground truncate">{preview}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-accent/10 text-accent font-semibold shrink-0">
                  {commodityLabel(conv.commodity)}
                </span>
              </div>
            </div>
            {conv.unread_count > 0 && (
              <div className="w-5 h-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold flex items-center justify-center shrink-0">
                {conv.unread_count > 9 ? "9+" : conv.unread_count}
              </div>
            )}
          </button>
        );
      })}
    </div>
  );
}
