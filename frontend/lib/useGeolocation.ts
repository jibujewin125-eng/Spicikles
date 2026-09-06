"use client";
import { useState, useEffect } from "react";

interface GeoPosition {
  lat: string;
  lng: string;
}

const DEFAULT: GeoPosition = { lat: "10.0", lng: "76.5" };
const CACHE_KEY = "ispice_geo";

export function useGeolocation(): GeoPosition {
  const [position, setPosition] = useState<GeoPosition>(() => {
    if (typeof window === "undefined") return DEFAULT;
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      try { return JSON.parse(cached); } catch {}
    }
    return DEFAULT;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) return;

    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const newPos = {
          lat: pos.coords.latitude.toFixed(4),
          lng: pos.coords.longitude.toFixed(4),
        };
        sessionStorage.setItem(CACHE_KEY, JSON.stringify(newPos));
        setPosition(newPos);
      },
      () => {
        if (process.env.NODE_ENV === "development") {
          console.warn("[Geolocation] Using default coordinates (Kerala)");
        }
      },
      { enableHighAccuracy: false, timeout: 5000 }
    );
  }, []);

  return position;
}