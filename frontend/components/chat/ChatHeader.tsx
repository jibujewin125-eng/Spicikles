"use client";

import { ArrowLeft } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { OnlineIndicator } from "./OnlineIndicator";
import type { ConversationData } from "@/lib/chat";

interface Props {
  conversation: ConversationData | null;
  online: boolean;
  onBack: () => void;
  loading?: boolean;
}

export function ChatHeader({ conversation, online, onBack, loading }: Props) {
  return (
    <header className="flex items-center gap-2 border-b border-border bg-[var(--bg-canvas)] px-2 py-2 sm:px-4">
      <button
        type="button"
        onClick={onBack}
        aria-label="Back to messages"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <ArrowLeft size={20} />
      </button>
      <div className="relative shrink-0">
        <UserAvatar
          name={conversation?.other_user_name ?? "User"}
          avatar_url={conversation?.other_user_avatar_url}
          size="md"
          className="w-10 h-10"
        />
        <div className="absolute -bottom-0.5 -right-0.5">
          <OnlineIndicator isOnline={online} size="sm" />
        </div>
      </div>
      <div className="min-w-0 flex-1">
        {loading ? (
          <div className="h-4 w-28 animate-pulse rounded bg-muted/30" />
        ) : (
          <>
            <h1 className="truncate text-base font-semibold text-foreground">
              {conversation?.other_user_name ?? "Conversation"}
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {conversation?.other_user_location ?? conversation?.other_user_role ?? ""}
              {online ? " · online" : ""}
            </p>
          </>
        )}
      </div>
    </header>
  );
}
