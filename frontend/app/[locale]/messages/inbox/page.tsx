"use client";

import { ChatInbox } from "@/components/chat/ChatInbox";

export default function InboxPage() {
  return (
    <div className="messaging-dark animate-in flex h-full flex-col bg-[var(--bg-canvas)]">
      <div className="flex-1 min-h-0 overflow-y-auto">
        <div className="max-w-2xl mx-auto w-full pb-2">
          <ChatInbox />
        </div>
      </div>
    </div>
  );
}
