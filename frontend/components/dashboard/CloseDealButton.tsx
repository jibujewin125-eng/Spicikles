"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface CloseDealButtonProps {
  /** The bid's public reference - the only reference a listing exposes. */
  bidPublicId: string;
  /** The farmer's expression the deal was made with. */
  expressionId: string;
  farmerName: string;
  onClosed?: () => void;
  className?: string;
}

/**
 * Close the deal behind a bid.
 *
 * A bid used to have two states - live and expired - so "this bid is
 * over" and "this bid traded" were the same thing. Closing records the
 * deal: the farmer's expression becomes completed, the bid leaves the
 * marketplace, and the other farmers who wanted the same bid are told
 * it is gone rather than left waiting on a bid that can no longer
 * trade.
 */
export function CloseDealButton({
  bidPublicId,
  expressionId,
  farmerName,
  onClosed,
  className = "",
}: CloseDealButtonProps) {
  const [confirming, setConfirming] = useState(false);
  const [closing, setClosing] = useState(false);

  const closeDeal = async () => {
    setClosing(true);
    try {
      const res = await fetch(`/api/traders/bids/${bidPublicId}/close`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ expression_id: expressionId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.detail?.detail || data.detail || "Couldn't close the deal");
        return;
      }
      setConfirming(false);
      toast.success(
        `Deal closed with ${farmerName}. The bid is off the marketplace.`
      );
      onClosed?.();
    } catch {
      toast.error("Network error. Please try again.");
    } finally {
      setClosing(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setConfirming(true);
        }}
        className={`inline-flex items-center gap-1 text-[10px] font-bold text-primary hover:text-brand-700 transition-colors ${className}`}
        title="Close deal"
      >
        <CheckCircle2 className="w-3 h-3" /> Close deal
      </button>

      {confirming && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => !closing && setConfirming(false)}
        >
          <div
            className="bg-card border border-border rounded-xl shadow-2xl w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-foreground">Close this deal?</h2>
              <button
                onClick={() => setConfirming(false)}
                disabled={closing}
                className="text-muted-foreground hover:text-foreground text-xl leading-none disabled:opacity-50"
                aria-label="Close"
              >
                &times;
              </button>
            </div>
            <p className="text-sm text-muted-foreground mb-2">
              This records the deal with{" "}
              <span className="font-semibold text-foreground">{farmerName}</span> as
              completed.
            </p>
            <p className="text-sm text-muted-foreground mb-6">
              The bid leaves the marketplace and cannot be re-activated. The chat
              history is kept, and any other farmer who wanted this bid is told it
              is closed.
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setConfirming(false)}
                disabled={closing}
              >
                Cancel
              </Button>
              <Button
                type="button"
                className="flex-1"
                loading={closing}
                onClick={closeDeal}
              >
                {closing ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : null}
                Confirm close
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
