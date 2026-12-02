"use client";

import { Button } from "@/components/ui/button";
import type { MessageData } from "@/lib/chat";

function inr(value?: string | null): string {
  if (!value) return "—";
  const num = Number(value);
  return Number.isFinite(num)
    ? num.toLocaleString("en-IN", { maximumFractionDigits: 2 })
    : value;
}

interface Props {
  message: MessageData;
  canRespond: boolean;
  busy?: boolean;
  onAccept: () => void;
  onCounter: () => void;
}

export function OfferCard({ message, canRespond, busy, onAccept, onCounter }: Props) {
  const offer = message.offer;
  const status = message.offer_status;
  return (
    <div className="w-[280px] max-w-full rounded-xl border border-border bg-card p-3.5">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Offer for the full lot
      </p>
      <p className="mt-1.5 font-mono text-2xl font-medium leading-tight text-foreground">
        ₹{inr(offer?.price_per_kg)}
        <span className="ml-1 text-xs font-normal text-muted-foreground">/kg</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {inr(offer?.quantity_kg)} kg
        {offer?.pickup_place ? `, pickup at ${offer.pickup_place}` : ""}
      </p>
      {offer?.note && <p className="mt-2 text-xs text-muted-foreground">{offer.note}</p>}
      {canRespond && status === "pending" ? (
        <div className="mt-3 flex gap-2">
          <Button
            type="button"
            size="sm"
            className="h-10 flex-1"
            disabled={busy}
            onClick={onAccept}
          >
            Accept offer
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-10 flex-1"
            disabled={busy}
            onClick={onCounter}
          >
            Counter
          </Button>
        </div>
      ) : (
        status && (
          <p className="mt-3 text-xs font-medium capitalize text-muted-foreground">
            {status === "countered" ? "Countered" : status}
          </p>
        )
      )}
    </div>
  );
}
