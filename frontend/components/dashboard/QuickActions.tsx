'use client';
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { Card } from "@/components/ui/card";
import { Plus, ShoppingBag, BarChart3, ListOrdered, Map } from "lucide-react";
import { cn } from "@/components/ui/utils";

export function QuickActions() {
  const locale = useLocale();

  const actions = [
    { label: "New Bid", href: `/${locale}/bids`, icon: <Plus className="w-4 h-4" />, variant: "default" as const },
    { label: "Marketplace", href: `/${locale}/marketplace`, icon: <ShoppingBag className="w-4 h-4" />, variant: "outline" as const },
    { label: "Map", href: `/${locale}/find-farmers`, icon: <Map className="w-4 h-4" />, variant: "outline" as const },
    { label: "Analytics", href: `/${locale}/analytics`, icon: <BarChart3 className="w-4 h-4" />, variant: "outline" as const },
    { label: "All Bids", href: `/${locale}/bids`, icon: <ListOrdered className="w-4 h-4" />, variant: "outline" as const },
  ];

  return (
    <Card className="p-4 border-border bg-card">
      <div className="flex items-center gap-3 overflow-x-auto scrollbar-hide">
        {actions.map((action) => (
<Link
              key={action.label}
              href={action.href}
              className={cn(
                "group inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium px-4 py-2.5 h-10 flex-shrink-0 transition-all duration-200 active:scale-95",
                action.variant === "default"
                  ? "bg-primary text-primary-foreground shadow-sm hover:bg-brand-700"
                  : "border border-input bg-background hover:bg-accent hover:text-accent-foreground"
              )}
          >
            {action.icon}
            {action.label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
