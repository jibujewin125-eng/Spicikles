"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/account/UserAvatar";
import { api } from "@/lib/api";
import type { MessageData } from "@/lib/chat";

type ConversationRow = {
  expression_id: string;
  commodity: string;
  status: string;
  farmer_name: string;
  farmer_avatar_url: string | null;
  trader_name: string;
  trader_avatar_url: string | null;
  created_at: string;
};

type ThreadDetail = {
  expression_id: string;
  commodity: string;
  status: string;
  yield_qty_kg: string;
  bid_price_per_kg: string;
  messages: MessageData[];
};

export default function AdminMessagesPage() {
  const [rows, setRows] = useState<ConversationRow[]>([]);
  const [detail, setDetail] = useState<ThreadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get<{ items: ConversationRow[] }>(
        "/admin/messages?page_size=50",
      );
      setRows(res.items || []);
    } catch (err: any) {
      setError(err?.message || "Could not load conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  const open = async (expressionId: string) => {
    try {
      setDetail(
        await api.get<ThreadDetail>(`/admin/messages/${expressionId}`),
      );
    } catch (err: any) {
      setError(err?.message || "Could not open the conversation");
    }
  };

  return (
    <div className="min-h-full space-y-6 bg-background p-4 text-foreground sm:p-6">
      <AdminPageHeader
        title="Messages"
        description="Read-only conversation monitoring. Every thread view is recorded in the audit log."
      />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={load} disabled={loading}>
          Refresh
        </Button>
      </div>

      {detail ? (
        <section className="surface rounded-xl p-4 sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-foreground">
                {detail.commodity} · {detail.yield_qty_kg} kg · ₹{detail.bid_price_per_kg}/kg
              </h2>
              <p className="text-xs text-muted-foreground capitalize">
                {detail.status.replace(/_/g, " ")}
              </p>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => setDetail(null)}>
              Close thread
            </Button>
          </div>
          <div className="max-h-[60vh] space-y-2 overflow-y-auto pr-1">
            {detail.messages.map((msg) => (
              <div key={msg.id} className="rounded-lg border border-border bg-muted/20 px-3 py-2">
                <div className="flex items-center gap-2">
                  <UserAvatar
                    name={msg.sender_name || "User"}
                    size="xs"
                  />
                  <span className="text-xs font-semibold text-foreground">
                    {msg.sender_name || "User"}
                  </span>
                  <span className="ml-auto text-[10px] text-muted-foreground">
                    {new Date(msg.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1.5 break-words text-sm text-foreground/90">
                  {msg.message_type === "offer"
                    ? `Offer ₹${msg.offer?.price_per_kg ?? "—"}/kg for ${msg.offer?.quantity_kg ?? "—"} kg`
                    : msg.content}
                </p>
              </div>
            ))}
            {detail.messages.length === 0 && (
              <p className="text-sm text-muted-foreground">No messages in this thread.</p>
            )}
          </div>
        </section>
      ) : (
        <section className="surface overflow-hidden rounded-xl">
          <div className="divide-y divide-border">
            {rows.map((row) => (
              <button
                key={row.expression_id}
                type="button"
                onClick={() => open(row.expression_id)}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/20"
              >
                <div className="flex -space-x-2">
                  <UserAvatar
                    name={row.farmer_name}
                    avatar_url={row.farmer_avatar_url}
                    size="sm"
                  />
                  <UserAvatar
                    name={row.trader_name}
                    avatar_url={row.trader_avatar_url}
                    size="sm"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {row.farmer_name} ↔ {row.trader_name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground capitalize">
                    {row.commodity} · {row.status.replace(/_/g, " ")}
                  </p>
                </div>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {new Date(row.created_at).toLocaleDateString()}
                </span>
              </button>
            ))}
            {!loading && rows.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                No conversations yet.
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
