"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import type { TransitionPhase } from "./NavigationTransitionProvider";

const loadLeafLoader = () => import("./LeafLoader").then((module) => module.LeafLoader);

const LeafLoader = dynamic(loadLeafLoader, { ssr: false });

interface PageTransitionOverlayProps {
  phase: TransitionPhase;
}

export function PageTransitionOverlay({ phase }: PageTransitionOverlayProps) {
  useEffect(() => {
    if (phase !== "idle") {
      return;
    }

    const warmUp = () => {
      void loadLeafLoader();
    };

    if (typeof window.requestIdleCallback === "function") {
      const idleHandle = window.requestIdleCallback(warmUp, { timeout: 2000 });
      return () => window.cancelIdleCallback(idleHandle);
    }

    const timeoutHandle = window.setTimeout(warmUp, 1200);
    return () => window.clearTimeout(timeoutHandle);
  }, [phase]);

  if (phase === "idle") {
    return null;
  }

  const isVisible = phase !== "exiting";

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-[3000] flex items-center justify-center overflow-hidden bg-background transition-opacity duration-200 motion-reduce:transition-none ${
        isVisible ? "opacity-100" : "opacity-0"
      }`}
      role="status"
      aria-live="polite"
      aria-label="Page transition in progress"
    >
      <LeafLoader />
    </div>
  );
}
