'use client';

/**
 * Trader city-level location setter.
 *
 * Security contract (mirrors the backend, routers/traders.py PATCH
 * /traders/location/city): this form NEVER submits coordinates. The trader
 * types a city name, picks a structured suggestion from the platform's own
 * /geo/search proxy, and the SERVER resolves the name again before storing
 * the coarse (~1 km) centroid. The landmark note is bounded plain text —
 * a hint, not a street address.
 */

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, MapPin, MapPinned, Trash2 } from "lucide-react";
import { api, isOfflineError } from "@/lib/api";

export interface TraderLocationState {
  method: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  landmark_note: string | null;
  has_location: boolean;
  updated_at: string | null;
}

export const EMPTY_LOCATION: TraderLocationState = {
  method: null,
  city: null,
  state: null,
  country: null,
  landmark_note: null,
  has_location: false,
  updated_at: null,
};

interface GeoResult {
  display_name: string;
  lat: string | number;
  lon: string | number;
  city: string;
  state: string;
  country: string;
}

const NOTE_LIMIT = 120;

export function CityLocationInput({
  location,
  onSaved,
  onRemoved,
}: {
  location: TraderLocationState | null;
  onSaved: (loc: TraderLocationState) => void;
  onRemoved: () => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<GeoResult | null>(null);
  const [note, setNote] = useState(location?.landmark_note ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seq = useRef(0);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Debounced city-name lookup through the platform's rate-limited proxy.
  // A request counter drops stale responses that land out of order. All
  // state updates happen inside the timer (or the change handler) so the
  // effect body itself only schedules work.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    if (debounce.current) clearTimeout(debounce.current);
    const current = ++seq.current;
    debounce.current = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get<{ results: GeoResult[] }>(
          `/geo/search?q=${encodeURIComponent(trimmed)}`
        );
        if (seq.current !== current) return;
        setResults(Array.isArray(res?.results) ? res.results : []);
      } catch (err) {
        if (seq.current !== current) return;
        setResults([]);
        if (!isOfflineError(err)) console.error("[CityLocationInput] search failed", err);
      } finally {
        if (seq.current === current) setSearching(false);
      }
    }, 350);
    return () => {
      if (debounce.current) clearTimeout(debounce.current);
    };
  }, [query]);

  function onQueryChange(value: string) {
    setQuery(value);
    setSelected(null);
    setSaved(false);
    if (value.trim().length < 2) {
      setResults([]);
      setSearching(false);
      if (debounce.current) clearTimeout(debounce.current);
    }
  }

  async function save() {
    if (!selected || saving) return;
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const res = await api.patch<{
        id: string;
        location_method: string;
        city: string | null;
        state: string | null;
        country: string | null;
        landmark_note: string | null;
        approximate: boolean;
        location_updated_at: string;
      }>("/traders/location/city", {
        city_query: selected.display_name,
        landmark_note: note.trim() ? note.trim() : null,
      });
      onSaved({
        method: res.location_method,
        city: res.city,
        state: res.state,
        country: res.country,
        landmark_note: res.landmark_note,
        has_location: true,
        updated_at: res.location_updated_at,
      });
      setSaved(true);
      setSelected(null);
      setQuery("");
      setResults([]);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Could not save your location. Try again in a moment."
      );
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.delete("/traders/location");
      onRemoved();
      setNote("");
      setQuery("");
      setSelected(null);
      setSaved(false);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Could not remove your location. Try again in a moment."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-card rounded-2xl border border-border p-4 sm:p-5 shadow-lg space-y-4">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
          <MapPinned className="w-5 h-5 text-primary" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-bold text-foreground">Set your store location by city</h4>
          <p className="text-xs text-muted-foreground mt-0.5">
            We store a city-level area (about a square kilometre) — never your exact address.
            Visible to signed-in users only.{" "}
            <Link href="/legal/privacy" className="underline hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
          </p>
        </div>
      </div>

      <div>
        <label
          htmlFor="city-location-input"
          className="text-xs font-bold text-foreground uppercase tracking-wider"
        >
          City
        </label>
        <div className="relative mt-1.5">
          <MapPin
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="city-location-input"
            type="text"
            autoComplete="off"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder={
              location?.city
                ? `${location.city}${location.state ? `, ${location.state}` : ""} — start typing to change`
                : "e.g. Kottayam"
            }
            className="w-full pl-9 pr-10 py-3 bg-background border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
            aria-autocomplete="list"
          />
          {searching && (
            <Loader2
              className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground animate-spin"
              aria-hidden="true"
            />
          )}
          {results.length > 0 && (
            <div
              className="absolute left-0 right-0 mt-2 z-30 max-h-56 overflow-auto rounded-xl border border-border bg-card shadow-2xl divide-y divide-border/60"
              role="listbox"
              aria-label="City suggestions"
            >
              {results.map((r, i) => (
                <button
                  key={`${r.display_name}-${i}`}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    setSelected(r);
                    setQuery([r.city, r.state].filter(Boolean).join(", ") || r.display_name);
                    setResults([]);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-muted transition-colors flex items-start gap-2"
                >
                  <MapPin className="w-4 h-4 text-primary mt-0.5 shrink-0" aria-hidden="true" />
                  <span className="text-sm text-foreground">{r.display_name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor="city-location-note"
          className="text-xs font-bold text-foreground uppercase tracking-wider"
        >
          Landmark note{" "}
          <span className="normal-case font-medium text-muted-foreground">
            (optional — e.g. &ldquo;4 km from Kottayam railway station&rdquo;)
          </span>
        </label>
        <input
          id="city-location-note"
          type="text"
          maxLength={NOTE_LIMIT}
          value={note}
          onChange={(e) => {
            setNote(e.target.value.slice(0, NOTE_LIMIT));
            setSaved(false);
          }}
          placeholder="Where roughly is your store?"
          className="mt-1.5 w-full px-4 py-3 bg-background border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <div className="text-right text-[11px] text-muted-foreground mt-1">
          {note.length}/{NOTE_LIMIT}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </div>
      )}
      {saved && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary"
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="font-semibold">Location saved.</span>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={save}
          disabled={!selected || saving}
          className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-brand-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Check className="w-4 h-4" aria-hidden="true" />
          )}
          {location?.has_location ? "Update location" : "Save location"}
        </button>
        {location?.has_location && (
          <button
            type="button"
            onClick={remove}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-muted text-foreground text-sm font-bold hover:bg-muted/70 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Remove
          </button>
        )}
      </div>
    </div>
  );
}

export default CityLocationInput;
