'use client';
import { Inbox } from "lucide-react";
import { cn } from "./utils";

interface EmptyStateProps {
  icon?: string | React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
  return (
    <div className={cn("flex flex-col items-center justify-center py-16 px-6 text-center", className)}>
      <div className="w-16 h-16 rounded-full bg-[hsl(var(--card))] border border-[hsl(var(--border))] flex items-center justify-center text-2xl mb-4 shadow-sm">
        {icon ?? <Inbox className="w-6 h-6 text-[hsl(var(--muted-foreground))]" />}
      </div>
      <h3 className="text-lg font-semibold text-[hsl(var(--foreground))] mb-1">{title}</h3>
      {description && <p className="text-sm text-[hsl(var(--muted-foreground))] max-w-xs mb-6">{description}</p>}
      {action}
    </div>
  );
}

