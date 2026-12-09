"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
} from "react";

import { describeApiFailure } from "@/lib/api";
import { Button } from "./button";
import { TransferPanel, type TransferState } from "./TransferPanel";

interface DownloadButtonProps {
  /** Same-origin URL that returns the file. */
  url: string;
  /** Name offered to the browser when the file is ready. */
  fileName: string;
  label?: string;
  className?: string;
  size?: ComponentProps<typeof Button>["size"];
  variant?: ComponentProps<typeof Button>["variant"];
}

/**
 * A real download flow with an honest, indeterminate status panel.
 *
 * `fetch` cannot report download progress without a streaming reader, so the
 * panel never invents a percentage. It covers the gap between the tap and the
 * browser having the blob, and keeps a retry path if the request fails.
 */
export function DownloadButton({
  url,
  fileName,
  label = "Download",
  className,
  size = "sm",
  variant = "outline",
}: DownloadButtonProps) {
  const [state, setState] = useState<TransferState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const handleDownload = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setState("active");
    setError(null);

    try {
      const res = await fetch(url, {
        credentials: "include",
        signal: controller.signal,
      });

      if (!res.ok) {
        const raw = await res.text();
        let parsed: unknown = raw;
        try {
          parsed = JSON.parse(raw);
        } catch {
          // Not JSON - keep the raw text for describeApiFailure.
        }
        throw new Error(describeApiFailure(parsed, res.status, "Download failed"));
      }

      const blob = await res.blob();
      if (abortRef.current !== controller) return;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);

      setState("success");
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return;
      if (abortRef.current !== controller) return;
      setError(err instanceof Error ? err.message : "Download failed");
      setState("error");
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  }, [fileName, url]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setError(null);
    setState(null);
  }, []);

  useEffect(() => {
    if (!state) return;

    const root = overlayRef.current;
    if (!root) return;

    const focusable = () =>
      Array.from(
        root.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);

    focusable()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;

      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !root.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !root.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  }, [state]);

  return (
    <>
      <Button
        type="button"
        size={size}
        variant={variant}
        className={className}
        onClick={handleDownload}
        loading={state === "active"}
      >
        {label}
      </Button>

      {state && (
        <div
          ref={overlayRef}
          className="fixed inset-0 z-[1900] flex items-end justify-center bg-background/80 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Download status"
        >
          <div className="w-full max-w-sm">
            <TransferPanel
              kind="downloading"
              state={state}
              title={state === "error" ? "Download failed" : undefined}
              description={state === "error" ? error ?? undefined : undefined}
              progressLabel={state === "active" ? "Preparing download" : undefined}
              onCancel={state === "active" ? handleCancel : undefined}
              onRetry={state === "error" ? handleDownload : undefined}
              onDone={state === "success" ? handleCancel : undefined}
            />
          </div>
        </div>
      )}
    </>
  );
}
