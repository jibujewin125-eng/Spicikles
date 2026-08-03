"use client";

import { cn } from "@/components/ui/utils";
import { Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface DashboardCardProps {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  loading?: boolean;
}

export function DashboardCard({
  title,
  description,
  action,
  children,
  className,
  loading = false,
}: DashboardCardProps) {
  if (loading) {
    return (
      <Card className={cn("bg-card border-border card-hover-glow", className)}>
        <CardHeader>
          <Skeleton className="h-5 w-32 bg-muted/30" />
          <Skeleton className="h-3 w-48 bg-muted/30" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-24 w-full bg-muted/30" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className={cn("bg-card border-border card-hover-glow", className)}>
      {(title || action) && (
        <CardHeader>
          {title && <CardTitle className="text-[var(--text-primary)] text-sm font-semibold">{title}</CardTitle>}
          {description && (
            <CardDescription className="text-[var(--text-muted)] text-xs">{description}</CardDescription>
          )}
          {action && <CardAction>{action}</CardAction>}
        </CardHeader>
      )}
      <CardContent>{children}</CardContent>
    </Card>
  );
}
