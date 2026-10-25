"use client";

import { ArrowLeft, MessageSquare } from "lucide-react";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { ChatInbox } from "@/components/chat/ChatInbox";

export default function InboxPage() {
  const locale = useLocale();

  return (
    <div className="animate-in h-full flex flex-col">
      <div className="bg-[var(--bg-canvas)] border-b border-border px-4 sm:px-6 py-3 flex items-center gap-3">
        <Link
          href={`/${locale}`}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-all"
        >
          <ArrowLeft size={18} />
        </Link>
        <div className="flex items-center gap-2">
          <MessageSquare size={18} className="text-primary" />
          <h1 className="text-lg font-bold text-foreground">Messages</h1>
        </div>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto w-full pb-2">
          <ChatInbox />
        </div>
      </div>
    </div>
  );
}
