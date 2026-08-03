"use client";

import { cn } from "@/components/ui/utils";

interface LiveBadgeProps {
  label?: string;
  className?: string;
}

export function LiveBadge({ label = "Live Market", className }: LiveBadgeProps) {
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium",
        "bg-[#22c55e]/10 text-[#22c55e] border border-[#22c55e]/20",
        className
      )}
      role="status"
      aria-live="polite"
      aria-label="Live market data is active"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#22c55e] opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#22c55e]" />
      </span>
      {label}
    </div>
  );
}
