"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useNavigationActions } from "./NavigationTransitionProvider";
import { getPathnameFromHref } from "./navigation-utils";

type AppRouter = ReturnType<typeof useRouter>;

export function useNavigationRouter() {
  const router = useRouter();
  const beginNavigation = useNavigationActions();

  const push = useCallback(
    (href: Parameters<AppRouter["push"]>[0], options?: Parameters<AppRouter["push"]>[1]) => {
      const targetPath = getPathnameFromHref(href);
      if (targetPath) {
        beginNavigation(targetPath);
      }
      router.push(href, options);
    },
    [beginNavigation, router],
  );

  const replace = useCallback(
    (href: Parameters<AppRouter["replace"]>[0], options?: Parameters<AppRouter["replace"]>[1]) => {
      const targetPath = getPathnameFromHref(href);
      if (targetPath) {
        beginNavigation(targetPath);
      }
      router.replace(href, options);
    },
    [beginNavigation, router],
  );

  const back = useCallback(() => {
    beginNavigation(null);
    router.back();
  }, [beginNavigation, router]);

  const forward = useCallback(() => {
    beginNavigation(null);
    router.forward();
  }, [beginNavigation, router]);

  return useMemo(() => ({ push, replace, back, forward }), [back, forward, push, replace]);
}
