"use client";

import { UserAvatar } from "@/components/account/UserAvatar";
import { OnlineIndicator } from "./OnlineIndicator";
import { cn } from "@/components/ui/utils";
import type { ConversationData } from "@/lib/chat";

function timeAgo(dateString: string | null): string {
  if (!dateString) return "";
  const seconds = Math.floor((Date.now() - new Date(dateString).getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return new Date(dateString).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function commodityTone(commodity: string): string {
  const key = commodity.toLowerCase();
  if (key.includes("cardamom")) return "bg-primary/15 text-primary";
  if (key.includes("turmeric")) return "bg-[rgba(245,158,11,.16)] text-[#f59e0b]";
  return "bg-muted/60 text-muted-foreground";
}

function preview(conv: ConversationData): string {
  const msg = conv.last_message;
  if (!msg) return "No messages yet";
  if (msg.message_type === "offer") {
    const price = msg.offer?.price_per_kg;
    return `Sent an offer${price ? ` for ₹${price}/kg` : ""}`;
  }
  if (msg.sender_id === conv.other_user_id) return msg.content;
  return `You: ${msg.content}`;
}

interface Props {
  conversation: ConversationData;
  online: boolean;
  onOpen: () => void;
}

export function ConversationRow({ conversation, online, onOpen }: Props) {
  const label = conversation.commodity.replace(/_/g, " ");
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-muted/20 active:bg-muted/30 transition-colors"
    >
      <div className="relative shrink-0">
        <UserAvatar
          name={conversation.other_user_name}
          avatar_url={conversation.other_user_avatar_url}
          size="md"
          className="w-12 h-12"
        />
        <div className="absolute -bottom-0.5 -right-0.5">
          <OnlineIndicator isOnline={online} size="sm" />
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "truncate text-[15px]",
              conversation.unread_count > 0
                ? "font-semibold text-foreground"
                : "font-medium text-foreground/90",
            )}
          >
            {conversation.other_user_name}
          </span>
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {timeAgo(conversation.updated_at)}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span
            className={cn(
              "truncate text-xs",
              conversation.unread_count > 0
                ? "text-foreground"
                : "text-muted-foreground",
            )}
          >
            {preview(conversation)}
          </span>
          <span
            className={cn(
              "shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-medium capitalize",
              commodityTone(conversation.commodity),
            )}
          >
            {label}
          </span>
        </div>
      </div>
      {conversation.unread_count > 0 && (
        <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-primary-foreground shrink-0">
          {conversation.unread_count > 9 ? "9+" : conversation.unread_count}
        </span>
      )}
    </button>
  );
}
