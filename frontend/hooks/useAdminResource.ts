"use client";

/**
 * Data fetching for the administration console.
 *
 * A deliberately small hook rather than a data-fetching library: the console
 * talks to one API with one auth mechanism, and the requirements are ordinary
 * (refetch on demand, keep the previous rows while a new page loads, surface
 * errors, abort superseded requests). Adding a caching library here would mean
 * more moving parts than the problem has.
 *
 * Behaviours that matter for a console an operator uses all day:
 *
 * - **Superseded requests are aborted.** Changing a filter rapidly must not let
 *   an earlier, slower response overwrite a later one.
 * - **Previous data survives a refetch.** The table does not blank out while
 *   paginating, so the layout does not jump under the operator's cursor.
 * - **Errors are readable.** The message from the API is kept, and the error
 *   code where the API sent one, so a page can explain a refusal specifically
 *   instead of showing a generic failure.
 */

import { useCallback, useEffect, useRef, useState } from "react";

export interface ApiError extends Error {
  status?: number;
  code?: string;
  retryAfter?: number;
}

export interface AdminResource<T> {
  data: T | undefined;
  /** True only for the first load, when there is nothing to show yet. */
  loading: boolean;
  /** True while any request is in flight, including background refetches. */
  refreshing: boolean;
  error: ApiError | null;
  refetch: () => void;
  /** Replace the cached value without a round trip, e.g. after an edit. */
  setData: (updater: T | ((previous: T | undefined) => T | undefined)) => void;
}

/**
 * Fetch a resource and keep it in sync with `deps`.
 *
 * `fetcher` must be stable or memoised; `deps` controls when a refetch happens,
 * exactly like a `useEffect` dependency list.
 */
export function useAdminResource<T>(
  fetcher: (signal: AbortSignal) => Promise<T>,
  deps: unknown[] = [],
  options: { enabled?: boolean } = {},
): AdminResource<T> {
  const enabled = options.enabled !== false;

  const [data, setDataState] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(enabled);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [nonce, setNonce] = useState(0);

  // Distinguishes the first load from a refetch so the skeleton only appears
  // when there is genuinely nothing to show.
  const hasLoadedOnce = useRef(false);
  const controllerRef = useRef<AbortController | null>(null);

  const fetcherRef = useRef(fetcher);

  // Keep the ref pointing at the latest fetcher without making the fetch
  // effect depend on the fetcher's identity - a new arrow function on
  // every render would otherwise refetch forever. The ref is written from
  // an effect because reading or writing `ref.current` during render is
  // not allowed; this effect is declared first so that it has already run
  // by the time the fetch effect below reads the ref.
  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  useEffect(() => {
    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;

    // The request is started from the effect's own async body rather than
    // straight from the effect body. A state update made synchronously by
    // an effect forces React into a second render pass before the browser
    // paints, and every update below belongs to the request rather than
    // to the effect.
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled || controller.signal.aborted) return;

      if (!enabled) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      if (!hasLoadedOnce.current) {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setError(null);

      try {
        const result = await fetcherRef.current(controller.signal);
        if (cancelled || controller.signal.aborted) return;
        setDataState(result);
        hasLoadedOnce.current = true;
      } catch (err: unknown) {
        if (cancelled || controller.signal.aborted) return;
        const apiError = err as ApiError;
        // An abort surfaced as a rejection is not a failure worth reporting.
        if (apiError?.name === "AbortError") return;
        setError(apiError instanceof Error ? apiError : new Error(String(err)));
      } finally {
        if (cancelled || controller.signal.aborted) return;
        setLoading(false);
        setRefreshing(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, nonce, ...deps]);

  const refetch = useCallback(() => setNonce((n) => n + 1), []);

  const setData = useCallback((updater: T | ((previous: T | undefined) => T | undefined)) => {
    setDataState((previous) =>
      typeof updater === "function" ? (updater as (p: T | undefined) => T | undefined)(previous) : updater,
    );
  }, []);

  return { data, loading, refreshing, error, refetch, setData };
}

/**
 * Debounce a rapidly changing value.
 *
 * Used for search boxes so a keystroke does not become a request, and so the
 * URL does not gain a history entry per character.
 */
export function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/** Read a value that stays correct across renders without retriggering effects. */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  // The ref is written from an effect rather than during render, because
  // reading or writing `ref.current` while rendering is not allowed. The
  // value is therefore current from the moment the effect has run - which
  // is what "latest" is for: an effect or an event handler reading it
  // later, never the render that produced it.
  useEffect(() => {
    ref.current = value;
  }, [value]);
  return ref;
}
