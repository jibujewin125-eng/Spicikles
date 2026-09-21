"use client";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { MapFilters } from "@/types/map";
import { LocateFixed, Search, SlidersHorizontal, X } from "lucide-react";

interface MapControlsProps {
  filters: MapFilters;
  setFilters: (filters: MapFilters) => void;
  /** Optional: center the map on the user's location. Hides the button when omitted. */
  onLocate?: () => void;
}

const SPICES = ["CARDAMOM", "BLACK_PEPPER", "TURMERIC", "NUTMEG"];

export function MapControls({ filters, setFilters, onLocate }: MapControlsProps) {
  const [showFilters, setShowFilters] = useState(false);

  const handleSearch = (query: string) => {
    setFilters({ ...filters, query });
  };

  const toggleSpice = (spice: string) => {
    const current = filters.spices;
    const newSpices = current.includes(spice)
      ? current.filter((s) => s !== spice)
      : [...current, spice];
    setFilters({ ...filters, spices: newSpices });
  };

  const toggleFilter = (key: keyof MapFilters, value: boolean) => {
    setFilters({ ...filters, [key]: value });
  };

  const hasActiveFilters = filters.organic || filters.exportReady || filters.spices.length > 0;

  return (
    <Card className="p-0 border-0 shadow-none bg-transparent">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search farmers, villages..."
            className="w-full pl-9 pr-3 py-2 bg-muted/50 border border-border rounded-lg text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-transparent"
            value={filters.query}
            onChange={(e) => handleSearch(e.target.value)}
          />
          {filters.query && (
            <button
              onClick={() => handleSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {onLocate && (
          <button
            onClick={onLocate}
            aria-label="Center map on my location"
            title="My location"
            className="p-2 rounded-lg border transition-colors bg-muted/50 border-border text-muted-foreground hover:text-foreground"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        )}
        <button
          onClick={() => setShowFilters(!showFilters)}
          aria-label="Toggle filters"
          className={`p-2 rounded-lg border transition-colors ${
            showFilters || hasActiveFilters
              ? "bg-primary/10 border-primary/30 text-primary"
              : "bg-muted/50 border-border text-muted-foreground hover:text-foreground"
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      {showFilters && (
        <div className="mt-3 pt-3 border-t border-border space-y-3">
          <div>
            <label className="text-xs font-bold text-foreground mb-1.5 block uppercase tracking-wider">Certifications</label>
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "organic" as const, label: "Organic", activeClass: "bg-green-500/10 border-green-500/30 text-green-600 dark:text-green-400" },
                { key: "exportReady" as const, label: "Export Ready", activeClass: "bg-blue-500/10 border-blue-500/30 text-blue-600 dark:text-blue-400" },
              ].map(({ key, label, activeClass }) => (
                <button
                  key={key}
                  onClick={() => toggleFilter(key, !filters[key])}
                  className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                    filters[key] ? activeClass : "bg-muted/50 border-border text-muted-foreground"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-bold text-foreground mb-1.5 block uppercase tracking-wider">Spices</label>
            <div className="flex flex-wrap gap-1.5">
              {SPICES.map((spice) => (
                <button
                  key={spice}
                  onClick={() => toggleSpice(spice)}
                  className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                    filters.spices.includes(spice)
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                      : "bg-muted/50 border-border text-muted-foreground"
                  }`}
                >
                  {spice.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
