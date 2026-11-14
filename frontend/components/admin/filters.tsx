"use client";

/**
 * Filter controls for the console's lists.
 *
 * Every control writes to the URL, so a filtered view is a link and a refresh
 * keeps the operator where they were. The search box is debounced and never
 * pushes history entries.
 *
 * Filters are presented as a row of small, labelled controls rather than a
 * collapsing "advanced filters" drawer, because an operator needs to see at a
 * glance which filters are active — a hidden filter is how a person concludes a
 * list is empty when it is not.
 */

import * as React from "react";
import { CalendarIcon, Search, X } from "lucide-react";
import type { DateRange } from "react-day-picker";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Search                                                              */
/* ------------------------------------------------------------------ */

export function SearchFilter({
  value,
  onChange,
  placeholder = "Search…",
  className,
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const [local, setLocal] = React.useState(value);
  const [lastValue, setLastValue] = React.useState(value);

  // Follow external changes (back button, "clear filters") without fighting
  // the user's typing. Adjusting during render keeps the displayed value in
  // sync with the prop without an extra effect-driven render.
  if (value !== lastValue) {
    setLastValue(value);
    setLocal(value);
  }

  React.useEffect(() => {
    if (local === value) return;
    const timer = setTimeout(() => onChange(local), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [local]);

  return (
    <div className={cn("relative", className)}>
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <Input
        value={local}
        onChange={(event) => setLocal(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-9 pl-8 pr-8 text-sm"
      />
      {local && (
        <button
          type="button"
          onClick={() => {
            setLocal("");
            onChange("");
          }}
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Select                                                              */
/* ------------------------------------------------------------------ */

export interface FilterOption {
  value: string;
  label: string;
  /** Optional count, rendered after the label when known. */
  count?: number;
}

export function SelectFilter({
  label,
  value,
  options,
  onChange,
  allLabel = "All",
  className,
}: {
  label: string;
  value: string;
  options: FilterOption[];
  onChange: (next: string) => void;
  allLabel?: string;
  className?: string;
}) {
  // Radix Select cannot carry an empty-string value, so "no filter" is a
  // sentinel that is translated back to an empty string on the way out.
  const ALL = "__all__";
  return (
    <div className={cn("min-w-0", className)}>
      <Select
        value={value === "" ? ALL : value}
        onValueChange={(next) => onChange(next === ALL ? "" : next)}
      >
        <SelectTrigger className="h-9 text-sm" aria-label={label}>
          <SelectValue placeholder={allLabel} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
              {typeof option.count === "number" ? ` (${option.count})` : ""}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Date range                                                          */
/* ------------------------------------------------------------------ */

const RANGE_PRESETS: { label: string; days: number }[] = [
  { label: "Last 7 days", days: 7 },
  { label: "Last 30 days", days: 30 },
  { label: "Last 90 days", days: 90 },
];

function toIsoStart(date: Date): string {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy.toISOString();
}

function toIsoEnd(date: Date): string {
  const copy = new Date(date);
  copy.setHours(23, 59, 59, 999);
  return copy.toISOString();
}

/**
 * Date-range filter backed by the shadcn Calendar.
 *
 * Emits inclusive ISO boundaries: the start of the first day and the end of the
 * last, so a one-day range still matches records created during that day rather
 * than only those created at exactly midnight.
 */
export function DateRangeFilter({
  from,
  to,
  onChange,
  label = "Date range",
}: {
  from: string;
  to: string;
  onChange: (next: { from: string; to: string }) => void;
  label?: string;
}) {
  const [open, setOpen] = React.useState(false);

  const selected: DateRange | undefined = React.useMemo(() => {
    if (!from && !to) return undefined;
    return {
      from: from ? new Date(from) : undefined,
      to: to ? new Date(to) : undefined,
    };
  }, [from, to]);

  const summary = React.useMemo(() => {
    if (!from && !to) return null;
    const format = (value: string) =>
      new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    if (from && to) return `${format(from)} – ${format(to)}`;
    if (from) return `From ${format(from)}`;
    return `Until ${format(to)}`;
  }, [from, to]);

  return (
    <div className="flex items-center gap-2">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className={cn("h-9 justify-start gap-2 text-sm font-normal", !summary && "text-muted-foreground")}
            aria-label={label}
          >
            <CalendarIcon className="h-3.5 w-3.5" aria-hidden />
            {summary ?? "Any dates"}
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <div className="flex flex-col gap-0 border-b border-border p-2 sm:flex-row sm:items-center">
            {RANGE_PRESETS.map((preset) => (
              <Button
                key={preset.label}
                variant="ghost"
                size="sm"
                className="justify-start text-xs"
                onClick={() => {
                  const now = new Date();
                  const start = new Date(now);
                  start.setDate(start.getDate() - (preset.days - 1));
                  onChange({ from: toIsoStart(start), to: toIsoEnd(now) });
                  setOpen(false);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
          <Calendar
            mode="range"
            numberOfMonths={1}
            defaultMonth={selected?.from ?? new Date()}
            selected={selected}
            onSelect={(range) => {
              onChange({
                from: range?.from ? toIsoStart(range.from) : "",
                to: range?.to ? toIsoEnd(range.to) : "",
              });
              if (range?.from && range?.to) setOpen(false);
            }}
          />
          {summary && (
            <div className="border-t border-border p-2">
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-center text-xs text-muted-foreground"
                onClick={() => {
                  onChange({ from: "", to: "" });
                  setOpen(false);
                }}
              >
                Clear dates
              </Button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Toolbar                                                             */
/* ------------------------------------------------------------------ */

/**
 * Wraps filter controls, and shows how many are active with a way to clear them.
 *
 * The active count matters: with several filters applied it is easy to read an
 * empty list as "no data" rather than "no matches".
 */
export function FilterBar({
  children,
  activeCount = 0,
  onClear,
  className,
}: {
  children: React.ReactNode;
  activeCount?: number;
  onClear?: () => void;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5",
        className,
      )}
    >
      {children}
      {activeCount > 0 && onClear && (
        <div className="ml-auto flex items-center gap-2">
          <Badge variant="secondary" className="text-[11px]">
            {activeCount} filter{activeCount === 1 ? "" : "s"}
          </Badge>
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={onClear}>
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}

/** Labelled wrapper for a single filter control. */
export function FilterField({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <Label className="sr-only">{label}</Label>
      {children}
    </div>
  );
}
