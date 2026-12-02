"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { Loader2, AlertCircle, RefreshCw } from "lucide-react";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { ChatThread } from "@/components/chat/ChatThread";
import { ChatHeader } from "@/components/chat/ChatHeader";
import { onSocketEvent } from "@/lib/socket";
import { fetchConversations, fetchConversation } from "@/lib/chat";
import type { ConversationData } from "@/lib/chat";

export default function ConversationPage() {
  const params = useParams();
  const router = useNavigationRouter();
  const locale = useLocale();
  const { user } = useAuth();
  const expressionId = params?.expressionId as string;

  const [conv, setConv] = useState<ConversationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const unsubOn = onSocketEvent("user_online", (data: any) => {
      if (data.user_id === conv?.other_user_id) setOnline(true);
    });
    const unsubOff = onSocketEvent("user_offline", (data: any) => {
      if (data.user_id === conv?.other_user_id) setOnline(false);
    });
    return () => {
      unsubOn();
      unsubOff();
    };
  }, [conv?.other_user_id]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchConversations();
      const found = data.find((c) => c.expression_id === expressionId);
      if (found) {
        setConv(found);
        return;
      }
      // Not in the list — ask for this conversation directly.
      const directConv = await fetchConversation(expressionId);
      if (!directConv) {
        setError("This conversation does not exist, or it was removed.");
        return;
      }
      setConv(directConv);
    } catch (err: any) {
      // A failed lookup is not the same as a missing conversation. Reporting
      // it as "Conversation not found" sent people looking for a deletion
      // that never happened.
      setError(err?.message || "Couldn't load this conversation");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!expressionId || !user) return;
    // The effect body itself must not set state synchronously
    // (react-hooks/set-state-in-effect), so the load starts on the next
    // tick - and is cancelled if the route changes first.
    const t = window.setTimeout(() => {
      load();
    }, 0);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expressionId, user]);

  return (
    <div className="messaging-dark animate-in flex h-full flex-col bg-[var(--bg-canvas)]">
      <ChatHeader
        conversation={conv}
        online={online}
        loading={loading}
        onBack={() => router.push(`/${locale}/messages/inbox`)}
      />
      {conv && (
        <div className="flex items-center gap-2 border-b border-border bg-[var(--bg-canvas)] px-4 py-2 text-xs">
          <span className="rounded-lg bg-primary/15 px-2 py-0.5 font-medium capitalize text-primary">
            {conv.commodity.replace(/_/g, " ")}
          </span>
          <span className="min-w-0 flex-1 truncate text-muted-foreground">
            {conv.yield_qty_kg ? `${conv.yield_qty_kg} kg` : "Lot details"}
            {conv.bid_price_per_kg ? ` · ₹${conv.bid_price_per_kg}/kg` : ""}
          </span>
          <span className="shrink-0 font-medium capitalize text-muted-foreground">
            {conv.expression_status?.replace(/_/g, " ") ?? "Open"}
          </span>
        </div>
      )}

      <div className="flex-1 max-w-5xl lg:max-w-6xl mx-auto w-full flex flex-col min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 size={24} className="animate-spin text-muted-foreground" />
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12">
            <div className="w-14 h-14 rounded-full bg-destructive/10 border border-destructive/30 flex items-center justify-center mb-4">
              <AlertCircle size={22} className="text-destructive" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-1">
              {error === "This conversation does not exist, or it was removed."
                ? "Conversation not found"
                : "Couldn't load this conversation"}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mb-6">{error}</p>
            <div className="flex gap-2">
              <button
                onClick={() => router.push(`/${locale}/messages/inbox`)}
                className="px-4 py-2 border border-border text-foreground rounded-xl text-sm font-semibold"
              >
                Back to Inbox
              </button>
              <button
                onClick={load}
                className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold inline-flex items-center gap-2"
              >
                <RefreshCw size={14} /> Try again
              </button>
            </div>
          </div>
        ) : !conv ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
            <h3 className="text-sm font-semibold text-foreground mb-1">Conversation not found</h3>
            <p className="text-xs text-muted-foreground mb-6">This conversation may have been removed.</p>
            <button
              onClick={() => router.push(`/${locale}/messages/inbox`)}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm font-semibold"
            >
              Back to Inbox
            </button>
          </div>
        ) : (
          <ChatThread
            expressionId={expressionId}
            userId={user!.id}
            otherUserName={conv.other_user_name}
            conversation={conv}
            isFarmer={String(user?.role ?? "").toLowerCase() === "farmer"}
          />
        )}
      </div>
    </div>
  );
}
