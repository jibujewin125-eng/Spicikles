"use client";

import { cn } from "@/components/ui/utils";

interface StatusIndicatorProps {
  status: "healthy" | "warning" | "critical" | "unknown";
  size?: "sm" | "md";
  label?: string;
  className?: string;
}

const statusColors = {
  healthy: {
    dot: "bg-success",
    glow: "shadow-[0_0_8px_rgb(var(--brand-rgb)/0.4)]",
    text: "text-brand-text",
  },
  warning: {
    dot: "bg-[#d97706]",
    glow: "shadow-[0_0_8px_rgba(217,119,6,0.4)]",
    text: "text-[#d97706]",
  },
  critical: {
    dot: "bg-[#dc2626]",
    glow: "shadow-[0_0_8px_rgba(220,38,38,0.4)]",
    text: "text-[#dc2626]",
  },
  unknown: {
    dot: "bg-[#78716c]",
    glow: "",
    text: "text-[#78716c]",
  },
};

export function StatusIndicator({
  status,
  size = "sm",
  label,
  className,
}: StatusIndicatorProps) {
  const colors = statusColors[status];
  const dotSize = size === "sm" ? "w-2 h-2" : "w-3 h-3";

  return (
    <div
      className={cn("flex items-center gap-2", className)}
      role="status"
      aria-label={label || `Status: ${status}`}
    >
      <div
        className={cn(
          "rounded-full",
          dotSize,
          colors.dot,
          status === "healthy" && "animate-pulse",
          colors.glow
        )}
      />
      {label && (
        <span className={cn("text-xs font-medium", colors.text)}>
          {label}
        </span>
      )}
    </div>
  );
}
