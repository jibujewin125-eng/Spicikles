"use client";
import { useState, useEffect } from "react";

interface GeoPosition {
  lat: string;
  lng: string;
}

const DEFAULT: GeoPosition = { lat: "10.0", lng: "76.5" };

export function useGeolocation(): GeoPosition {
  const [position, setPosition] = useState<GeoPosition>(DEFAULT);

  useEffect(() => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPosition({
          lat: pos.coords.latitude.toFixed(4),
          lng: pos.coords.longitude.toFixed(4),
        });
      },
      () => {
        // Permission denied or error — use default
      },
      { enableHighAccuracy: false, timeout: 5000 }
    );
  }, []);

  return position;
}