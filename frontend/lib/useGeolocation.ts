"use client";
import { useState, useEffect } from "react";

interface GeoPosition {
  lat: string;
  lng: string;
}

export type GeoStatus = "pending" | "granted" | "denied" | "unavailable";

export interface GeoResult extends GeoPosition {
  status: GeoStatus;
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
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      setStatus("granted");
      return;
    }

    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newPos = {
          lat: pos.coords.latitude.toFixed(4),
          lng: pos.coords.longitude.toFixed(4),
        };
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(newPos));
        setPosition(newPos);
        setStatus("granted");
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

  return { ...position, status };
}