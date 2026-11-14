"use client";

/**
 * Confirmation dialogs for consequential actions.
 *
 * Two forms, because the actions genuinely differ:
 *
 * - `ConfirmDialog` for something reversible and self-evident, which asks once.
 * - `ReasonDialog` for anything that restricts a person or the platform. It
 *   requires a written reason, and the backend enforces the same minimum, so the
 *   audit trail always explains *why* an action was taken. A suspension with no
 *   recorded reason is very hard to review later, and the person affected has no
 *   way to understand or contest it.
 *
 * Both dialogs keep the confirm button disabled until the form is valid, rather
 * than allowing the request and showing an error, so a failed attempt never
 * reaches the API.
 */

import * as React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

const MIN_REASON_LENGTH = 5;

interface ReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  /** Shown in a highlighted block, e.g. what exactly will be affected. */
  consequence?: React.ReactNode;
  /** Label for the reason field. */
  reasonLabel?: string;
  reasonPlaceholder?: string;
  minimumLength?: number;
  required?: boolean;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: (values: { reason: string; durationDays?: number }) => Promise<void>;
  /** Show the optional duration control. */
  withDuration?: boolean;
}

export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  consequence,
  reasonLabel = "Reason",
  reasonPlaceholder = "Why is this action being taken? This is recorded.",
  minimumLength = MIN_REASON_LENGTH,
  required = true,
  confirmLabel,
  destructive = true,
  onConfirm,
  withDuration = false,
}: ReasonDialogProps) {
  const [reason, setReason] = React.useState("");
  const [durationDays, setDurationDays] = React.useState("");
  const [pending, setPending] = React.useState(false);
  const [lastOpen, setLastOpen] = React.useState(open);

  // Start each dialog session with a clean form. Adjusting the state while
  // rendering avoids an extra effect-driven render.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setReason("");
      setDurationDays("");
      setPending(false);
    }
  }

  const trimmed = reason.trim();
  const valid = !required || trimmed.length >= minimumLength;

  const handleConfirm = async (event: React.MouseEvent) => {
    event.preventDefault();
    if (!valid || pending) return;

    let parsedDuration: number | undefined;
    if (withDuration && durationDays.trim()) {
      parsedDuration = Number.parseInt(durationDays, 10);
      if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
        toast.error("Duration must be a whole number of days.");
        return;
      }
    }

    setPending(true);
    try {
      await onConfirm({ reason: trimmed, durationDays: parsedDuration });
      onOpenChange(false);
    } catch (error) {
      // Keep the dialog open so the operator can correct and retry, and show the
      // API's own message rather than a generic failure.
      toast.error(error instanceof Error ? error.message : "The action failed.");
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>

        {consequence && (
          <div
            className={cn(
              "rounded-lg border px-3 py-2 text-xs",
              destructive
                ? "border-destructive/30 bg-destructive/10 text-foreground"
                : "border-[var(--turmeric)]/30 bg-[var(--turmeric)]/10 text-foreground",
            )}
          >
            <div className="flex gap-2">
              <AlertTriangle
                className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", destructive ? "text-destructive" : "text-[var(--turmeric)]")}
                aria-hidden
              />
              <div className="min-w-0">{consequence}</div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="reason-field">
              {reasonLabel}
              {required && <span className="ml-1 text-muted-foreground">(required)</span>}
            </Label>
            <Textarea
              id="reason-field"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={reasonPlaceholder}
              rows={3}
              autoFocus
              disabled={pending}
            />
            {required && trimmed.length > 0 && trimmed.length < minimumLength && (
              <p className="text-xs text-destructive">
                At least {minimumLength} characters are required.
              </p>
            )}
          </div>

          {withDuration && (
            <div className="space-y-1.5">
              <Label htmlFor="duration-field">
                Duration in days<span className="ml-1 text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="duration-field"
                type="number"
                min={1}
                max={3650}
                value={durationDays}
                onChange={(event) => setDurationDays(event.target.value)}
                placeholder="Leave empty for indefinite"
                disabled={pending}
              />
              <p className="text-xs text-muted-foreground">
                A timed suspension lifts on its own once it elapses.
              </p>
            </div>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={!valid || pending}
            className={cn(
              destructive && buttonVariants({ variant: "destructive" }),
              "gap-2",
            )}
          >
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  destructive = true,
  onConfirm,
}: ConfirmDialogProps) {
  const [pending, setPending] = React.useState(false);
  const [lastOpen, setLastOpen] = React.useState(open);

  // A fresh dialog must not open with the previous one's spinner still
  // showing. The reset is adjusted while rendering rather than in an
  // effect: a state update made synchronously by an effect forces React
  // into a second render pass before the browser paints.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) setPending(false);
  }

  const handleConfirm = async (event: React.MouseEvent) => {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The action failed.");
    } finally {
      setPending(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={pending}
            className={cn(destructive && buttonVariants({ variant: "destructive" }), "gap-2")}
          >
            {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/**
 * A confirmation that offers an undo.
 *
 * `describe` returns the text shown in the toast; the action itself is described
 * in the dialog so the operator confirms what they think they are confirming.
 */
export function useUndoableAction() {
  return React.useCallback(
    async function run<T>(options: {
      action: () => Promise<T>;
      undo: () => Promise<void>;
      message: string | ((result: T) => string);
      undoLabel?: string;
    }) {
      const result = await options.action();
      const message =
        typeof options.message === "function" ? options.message(result) : options.message;

      toast.success(message, {
        action: {
          label: options.undoLabel ?? "Undo",
          onClick: async () => {
            try {
              await options.undo();
              toast.success("Change reverted.");
            } catch (error) {
              toast.error(error instanceof Error ? error.message : "Could not revert the change.");
            }
          },
        },
      });
      return result;
    },
    [],
  );
}
