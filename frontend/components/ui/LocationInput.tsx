"use client";

import { useState, useEffect, useRef } from "react";
import { MapPin, Loader2 } from "lucide-react";

interface LocationResult {
  display_name: string;
  lat: string;
  lon: string;
  city: string;
  state: string;
  country: string;
}

interface LocationInputProps {
  value: string;
  onChange: (value: string, lat?: string, lng?: string) => void;
  placeholder?: string;
}

export function LocationInput({ value, onChange, placeholder = "Enter your location" }: LocationInputProps) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<LocationResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ref = useRef<HTMLDivElement>(null);

  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setQuery(value);
  }

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const handleInput = (text: string) => {
    setQuery(text);
    onChange(text);
    if (timerRef.current) clearTimeout(timerRef.current);
    if (text.trim().length < 2) {
      setResults([]);
      setOpen(false);
      return;
    }
    timerRef.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/geo/search?q=${encodeURIComponent(text.trim())}`);
        const data = await res.json();
        setResults(data.results || []);
        setOpen(data.results?.length > 0);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 400);
  };

  const select = (item: LocationResult) => {
    setQuery(item.display_name);
    onChange(item.display_name, item.lat, item.lon);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative w-full">
      <div className="relative">
        <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleInput(e.target.value)}
          onFocus={() => results.length > 0 && setOpen(true)}
          placeholder={placeholder}
          className="w-full pl-9 pr-9 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-accent/30 focus:outline-none text-foreground text-sm"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
        )}
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-50 mt-1 w-full bg-card border border-border rounded-xl shadow-xl max-h-60 overflow-y-auto">
          {results.map((item, i) => (
            <button
              key={i}
              type="button"
              onClick={() => select(item)}
              className="w-full text-left px-4 py-3 text-sm hover:bg-muted/30 transition-colors border-b border-border last:border-b-0"
            >
              <div className="text-foreground font-medium truncate">{item.display_name.split(",")[0]}</div>
              <div className="text-muted-foreground text-xs truncate">
                {[item.city, item.state, item.country].filter(Boolean).join(", ")}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
