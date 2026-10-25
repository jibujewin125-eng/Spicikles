import { cn } from "@/lib/utils";

/**
 * Canonical status/trend pill shared by dashboard, trader and analytics
 * surfaces so the four formerly hand-rolled pill styles stay one language.
 * The shape (radius, padding, type) is fixed; the tone (background/text) is
 * caller-provided, keeping domain colour maps local to each surface.
 */
export function StatusPill({ className, dot = false, children }: {
  className?: string;
  dot?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap", className)}>
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5" />}
      {children}
    </span>
  );
}
