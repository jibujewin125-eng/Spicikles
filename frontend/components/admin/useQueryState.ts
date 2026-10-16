"use client";

/**
 * Filter state that lives in the URL.
 *
 * Every list in the console keeps its filters, sort and page in the query
 * string. That means: a filtered view can be sent to a colleague as a link, a
 * refresh keeps the operator where they were, and the browser's back button
 * steps back through an investigation instead of leaving the console.
 *
 * Updates use `replace` rather than `push` so that typing in a search box does
 * not fill the history with one entry per keystroke. Page changes push, because
 * stepping back through pages is a navigation the operator expects to undo.
 */

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export interface QueryStateOptions {
  /** Query keys to drop when their value is empty, so URLs stay readable. */
  defaults?: Record<string, string>;
}

export function useQueryState() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const params = useMemo(() => new URLSearchParams(searchParams.toString()), [searchParams]);

  const get = useCallback(
    (key: string, fallback = ""): string => params.get(key) ?? fallback,
    [params],
  );

  const getNumber = useCallback(
    (key: string, fallback: number): number => {
      const raw = params.get(key);
      if (raw === null) return fallback;
      const parsed = Number.parseInt(raw, 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    },
    [params],
  );

  const getBool = useCallback((key: string, fallback = false): boolean => {
    const raw = params.get(key);
    if (raw === null) return fallback;
    return raw === "true" || raw === "1";
  }, [params]);

  /**
   * Update several keys at once.
   *
   * Passing an empty string, null or undefined removes the key, so a cleared
   * search box does not leave `?search=` behind.
   */
  const patch = useCallback(
    (updates: Record<string, string | number | boolean | null | undefined>, options: { push?: boolean } = {}) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null || value === undefined || value === "" || value === false) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      }
      const target = next.toString() ? `${pathname}?${next.toString()}` : pathname;
      // `scroll: false` keeps the table from jumping to the top when a filter
      // changes, which would lose the operator's place.
      if (options.push) {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [params, pathname, router],
  );

  const clear = useCallback(
    (keys?: string[]) => {
      if (!keys) {
        router.replace(pathname, { scroll: false });
        return;
      }
      const next = new URLSearchParams(params.toString());
      keys.forEach((key) => next.delete(key));
      const target = next.toString() ? `${pathname}?${next.toString()}` : pathname;
      router.replace(target, { scroll: false });
    },
    [params, pathname, router],
  );

  const activeFilterCount = useMemo(() => {
    return Array.from(params.keys()).filter((key) => !["page", "page_size", "sort", "order"].includes(key)).length;
  }, [params]);

  return { get, getNumber, getBool, patch, clear, activeFilterCount, params };
}

/**
 * Toggle a value in a comma-separated URL parameter.
 *
 * Used by multi-select filters so that `?status=open,investigating` round-trips
 * through the URL as one readable key.
 */
export function toggleInList(current: string, value: string): string {
  const parts = current ? current.split(",").filter(Boolean) : [];
  const index = parts.indexOf(value);
  if (index >= 0) parts.splice(index, 1);
  else parts.push(value);
  return parts.join(",");
}

export function listHas(current: string, value: string): boolean {
  return current ? current.split(",").includes(value) : false;
}
