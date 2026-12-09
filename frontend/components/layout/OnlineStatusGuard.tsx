"use client";

import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { StatusScreen } from "@/components/ui/StatusScreen";

/**
 * Full-screen offline state.
 *
 * It only reacts to the browser's own connectivity signal. A request that
 * fails while the browser still reports a connection is a server error, not
 * an offline state, and is handled by the error screens instead.
 */
export function OnlineStatusGuard() {
  const [offline, setOffline] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      setOffline(!navigator.onLine);
      if (navigator.onLine) setAttempted(false);
    };

    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  // The offline state is blocking, so keyboard focus must stay on it. Without
  // the trap, Tab walks into the visually covered page behind the overlay.
  useEffect(() => {
    if (!offline) return;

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
  }, [offline]);

  if (!offline) return null;

  return (
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="No internet connection"
      className="fixed inset-0 z-[2000] overflow-y-auto bg-background"
    >
      <StatusScreen
        kind="offline"
        description={
          attempted
            ? "Still offline. Check Wi-Fi or mobile data, then try again. Anything already on this page is still here."
            : undefined
        }
        primaryAction={
          <Button
            type="button"
            size="lg"
            onClick={() => {
              if (navigator.onLine) {
                setOffline(false);
                setAttempted(false);
              } else {
                setAttempted(true);
              }
            }}
          >
            Try again
          </Button>
        }
      />
    </div>
  );
}
