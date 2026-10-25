"use client";

import { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { ChatThread } from "@/components/chat/ChatThread";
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

  useEffect(() => {
    if (!expressionId || !user) return;

    fetchConversations()
      .then((data) => {
        const found = data.find((c) => c.expression_id === expressionId);
        if (found) {
          setConv(found);
          setLoading(false);
        } else {
          fetchConversation(expressionId)
            .then((directConv) => {
              setConv(directConv);
              setLoading(false);
            })
            .catch(() => setLoading(false));
        }
      })
      .catch(() => setLoading(false));
  }, [expressionId, user]);

  return (
    <div className="animate-in h-full flex flex-col">
      <div className="bg-[var(--bg-canvas)] border-b border-border px-4 sm:px-6 py-3 flex items-center gap-3">
        <button
          onClick={() => router.push(`/${locale}/messages/inbox`)}
          className="w-9 h-9 rounded-xl flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-muted/30 transition-all"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="h-4 w-24 bg-muted/30 rounded animate-pulse" />
          ) : (
            <>
              <h1 className="text-sm font-bold text-foreground truncate">
                {conv?.other_user_name ?? "Conversation"}
              </h1>
              {conv && (
                <p className="text-[11px] text-muted-foreground capitalize">
                  {conv.commodity.replace(/_/g, " ")}
                </p>
              )}
            </>
          )}
        </div>
      </div>

      <div className="flex-1 max-w-2xl mx-auto w-full flex flex-col min-h-0">
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 size={24} className="animate-spin text-muted-foreground" />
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
          />
        )}
      </div>
    </div>
  );
}
