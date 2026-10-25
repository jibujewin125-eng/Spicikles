"use client";
import { useState, useEffect } from "react";

interface GeoPosition {
  lat: string;
  lng: string;
}

export type GeoStatus = "pending" | "granted" | "denied" | "unavailable";

export interface GeoResult extends GeoPosition {
  status: GeoStatus;
  /**
   * Explicit re-fix: always asks the device again, bypassing the cached
   * position, and overwrites the cache on success. Resolves null when the
   * device cannot provide a fix. Hook state is intentionally left untouched —
   * callers use the returned position (this keeps the automatic first fix and
   * a manual re-fix from fighting over the same component state).
   */
  refresh: () => Promise<GeoPosition | null>;
}

const DEFAULT: GeoPosition = { lat: "10.0", lng: "76.5" };
const CACHE_KEY = "spicikles_geo";

export function useGeolocation(): GeoResult {
  const [position, setPosition] = useState<GeoPosition>(() => {
    if (typeof window === "undefined") return DEFAULT;
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      try { return JSON.parse(cached); } catch {}
    }
    return DEFAULT;
  });
  const [status, setStatus] = useState<GeoStatus>(() => {
    if (typeof window === "undefined") return "pending";
    if (sessionStorage.getItem(CACHE_KEY)) return "granted";
    if (!navigator.geolocation) return "unavailable";
    return "pending";
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Cache and geolocation support are both resolved by the state
    // initializers above; this effect only performs the async request that
    // may still be pending (its callbacks are the only allowed setState here).
    if (sessionStorage.getItem(CACHE_KEY)) return;
    if (!navigator.geolocation) return;

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newPos = {
          lat: pos.coords.latitude.toFixed(4),
          lng: pos.coords.longitude.toFixed(4),
        };
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(newPos));
        setStatus("granted");
        setPosition(newPos);
      },
      () => {
        if (process.env.NODE_ENV === "development") {
          console.warn("[Geolocation] Using default coordinates (Kerala)");
        }
        setStatus("denied");
      },
      { enableHighAccuracy: false, timeout: 5000 }
    );
  }, []);

  const refresh = (): Promise<GeoPosition | null> => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      return Promise.resolve(null);
    }
    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const newPos = {
            lat: pos.coords.latitude.toFixed(4),
            lng: pos.coords.longitude.toFixed(4),
          };
          try {
            sessionStorage.setItem(CACHE_KEY, JSON.stringify(newPos));
          } catch {}
          resolve(newPos);
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 8000 }
      );
    });
  };

  return { ...position, status, refresh };
}