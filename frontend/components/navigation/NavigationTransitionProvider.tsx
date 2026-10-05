"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { PageTransitionOverlay } from "./PageTransition";
import { normalizePathname } from "./navigation-utils";

export type TransitionPhase = "idle" | "entering" | "active" | "exiting";

type NavigationIntent = {
  id: number;
  targetPath: string | null;
};

type BeginNavigation = (targetPath?: string | null) => void;

const MIN_VISIBLE_DURATION = 1000;
const ENTER_DURATION = 140;
const EXIT_DURATION = 200;
const WATCHDOG_DURATION = 10000;
const HISTORY_SETTLE_DURATION = 180;
const ROUTE_MISMATCH_DURATION = 220;

const NavigationActionsContext = createContext<BeginNavigation>(() => undefined);
const NavigationPhaseContext = createContext<TransitionPhase>("idle");

function clearTimer(timer: { current: ReturnType<typeof setTimeout> | null }) {
  if (timer.current !== null) {
    clearTimeout(timer.current);
    timer.current = null;
  }
}

export function NavigationTransitionProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [phase, setPhase] = useState<TransitionPhase>("idle");
  const phaseRef = useRef<TransitionPhase>("idle");
  const pathnameRef = useRef(pathname);
  const intentRef = useRef<NavigationIntent | null>(null);
  const sequenceRef = useRef(0);
  const visibleSinceRef = useRef<number | null>(null);
  const enterTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const finishTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const watchdogTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const historyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeMismatchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updatePhase = useCallback((nextPhase: TransitionPhase) => {
    phaseRef.current = nextPhase;
    setPhase(nextPhase);
  }, []);

  const finishNavigation = useCallback(
    (navigationId: number, respectMinimum = true) => {
      const intent = intentRef.current;
      const currentPhase = phaseRef.current;

      if (!intent || intent.id !== navigationId || currentPhase === "idle" || currentPhase === "exiting") {
        return;
      }

      clearTimer(enterTimerRef);
      clearTimer(finishTimerRef);
      clearTimer(exitTimerRef);
      clearTimer(routeMismatchTimerRef);

      const elapsed = visibleSinceRef.current ? Date.now() - visibleSinceRef.current : MIN_VISIBLE_DURATION;
      const remaining = respectMinimum ? Math.max(0, MIN_VISIBLE_DURATION - elapsed) : 0;

      finishTimerRef.current = setTimeout(() => {
        if (intentRef.current?.id !== navigationId) {
          return;
        }

        updatePhase("exiting");
        exitTimerRef.current = setTimeout(() => {
          if (intentRef.current?.id !== navigationId) {
            return;
          }

          intentRef.current = null;
          visibleSinceRef.current = null;
          clearTimer(watchdogTimerRef);
          updatePhase("idle");
        }, EXIT_DURATION);
      }, remaining);
    },
    [updatePhase],
  );

  const beginNavigation = useCallback(
    (targetPath?: string | null) => {
      const normalizedTarget = targetPath ? normalizePathname(targetPath) : null;
      if (normalizedTarget && normalizedTarget === normalizePathname(pathnameRef.current)) {
        return;
      }

      clearTimer(enterTimerRef);
      clearTimer(finishTimerRef);
      clearTimer(exitTimerRef);
      clearTimer(routeMismatchTimerRef);
      clearTimer(watchdogTimerRef);
      clearTimer(historyTimerRef);

      const navigationId = ++sequenceRef.current;
      intentRef.current = {
        id: navigationId,
        targetPath: normalizedTarget,
      };

      if (phaseRef.current === "idle") {
        visibleSinceRef.current = Date.now();
      }

      updatePhase("entering");

      enterTimerRef.current = setTimeout(() => {
        if (intentRef.current?.id === navigationId && phaseRef.current === "entering") {
          updatePhase("active");
        }
      }, ENTER_DURATION);

      watchdogTimerRef.current = setTimeout(() => {
        finishNavigation(navigationId);
      }, WATCHDOG_DURATION);
    },
    [finishNavigation, updatePhase],
  );

  useEffect(() => {
    pathnameRef.current = pathname;
    const intent = intentRef.current;

    if (!intent || phaseRef.current === "idle" || phaseRef.current === "exiting") {
      return;
    }

    const normalizedPathname = normalizePathname(pathname);
    if (intent.targetPath && intent.targetPath !== normalizedPathname) {
      clearTimer(routeMismatchTimerRef);
      routeMismatchTimerRef.current = setTimeout(() => {
        if (intentRef.current?.id !== intent.id) {
          return;
        }

        if (normalizePathname(pathnameRef.current) !== intent.targetPath) {
          finishNavigation(intent.id);
        }
      }, ROUTE_MISMATCH_DURATION);

      return () => clearTimer(routeMismatchTimerRef);
    }

    clearTimer(routeMismatchTimerRef);

    let secondFrame: number | ReturnType<typeof setTimeout> | null = null;
    let firstFrame: number | ReturnType<typeof setTimeout> | null = null;
    const complete = () => finishNavigation(intent.id);

    if (typeof window.requestAnimationFrame === "function") {
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(complete);
      });
    } else {
      firstFrame = window.setTimeout(() => {
        secondFrame = window.setTimeout(complete, 0);
      }, 0);
    }

    return () => {
      if (firstFrame !== null) {
        if (typeof window.cancelAnimationFrame === "function" && typeof firstFrame === "number") {
          window.cancelAnimationFrame(firstFrame);
        } else {
          clearTimeout(firstFrame);
        }
      }
      if (secondFrame !== null) {
        clearTimeout(secondFrame);
      }
    };
  }, [finishNavigation, pathname]);

  useEffect(() => {
    const handlePopState = () => {
      const previousPathname = pathnameRef.current;
      beginNavigation(null);
      clearTimer(historyTimerRef);
      historyTimerRef.current = setTimeout(() => {
        if (pathnameRef.current === previousPathname) {
          const navigationId = intentRef.current?.id;
          if (navigationId) {
            finishNavigation(navigationId, false);
          }
        }
      }, HISTORY_SETTLE_DURATION);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      clearTimer(historyTimerRef);
    };
  }, [beginNavigation, finishNavigation]);

  useEffect(
    () => () => {
      clearTimer(enterTimerRef);
      clearTimer(finishTimerRef);
      clearTimer(exitTimerRef);
      clearTimer(routeMismatchTimerRef);
      clearTimer(watchdogTimerRef);
      clearTimer(historyTimerRef);
    },
    [],
  );

  return (
    <NavigationActionsContext.Provider value={beginNavigation}>
      <NavigationPhaseContext.Provider value={phase}>
        {children}
        <PageTransitionOverlay phase={phase} />
      </NavigationPhaseContext.Provider>
    </NavigationActionsContext.Provider>
  );
}

export function useNavigationActions() {
  return useContext(NavigationActionsContext);
}

export function useNavigationTransition() {
  return {
    phase: useContext(NavigationPhaseContext),
    beginNavigation: useNavigationActions(),
  };
}
