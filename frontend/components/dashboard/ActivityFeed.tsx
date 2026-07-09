'use client';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock, ArrowRight } from "lucide-react";

interface ActivityItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  time: string;
  status: "active" | "pending" | "expired" | "completed";
}

const mockActivities: ActivityItem[] = [
  { id: "1", type: "expression", title: "Rajesh Kumar expressed interest in Cardamom", subtitle: "500 kg · ₹2,450/kg", time: "12 min ago", status: "active" },
  { id: "2", type: "bid", title: "Black Pepper bid #4 expires in 2 days", subtitle: "₹620/kg · 1,200 kg needed", time: "1 hr ago", status: "pending" },
  { id: "3", type: "price", title: "Cardamom price up 1.2% today", subtitle: "Now ₹2,480/kg", time: "2 hrs ago", status: "active" },
  { id: "4", type: "expression", title: "Meena Devi expressed interest in Turmeric", subtitle: "200 kg · ₹180/kg", time: "3 hrs ago", status: "active" },
  { id: "5", type: "deal", title: "Deal closed with Suresh Babu", subtitle: "Nutmeg 800 kg delivered", time: "Yesterday", status: "completed" },
  { id: "6", type: "expression", title: "Arun Nair expressed interest in Nutmeg", subtitle: "350 kg · ₹850/kg", time: "Yesterday", status: "pending" },
  { id: "7", type: "bid", title: "Turmeric bid #7 expired", subtitle: "₹175/kg · No expressions received", time: "2 days ago", status: "expired" },
];

const statusColors = {
  active: "bg-primary/10 text-primary",
  pending: "bg-amber-500/10 text-amber-400",
  expired: "bg-muted/50 text-muted-foreground",
  completed: "bg-green-500/10 text-green-400",
};

const typeIcons: Record<string, string> = {
  expression: "📋",
  bid: "📢",
  price: "📈",
  deal: "🤝",
};

export function ActivityFeed({ loading }: { loading?: boolean }) {
  if (loading) {
    return (
    <Card className="p-5 border-border bg-card card-hover">
        <Skeleton className="h-5 w-32 mb-4" />
        <div className="space-y-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="flex items-center gap-3">
              <Skeleton className="w-9 h-9 rounded-full" />
              <div className="flex-1">
                <Skeleton className="h-3.5 w-3/4 mb-1.5" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-5 border-border bg-card">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-bold text-foreground">Activity</h3>
        <Badge variant="outline" className="text-xs border-primary/30 text-primary">
          <span className="w-1.5 h-1.5 rounded-full bg-primary mr-1 live-pulse" /> Live
        </Badge>
      </div>
      <div className="space-y-1 stagger-in">
        {mockActivities.map((item, i) => (
          <div
            key={item.id}
            className={`flex items-start gap-3 py-3 px-2 rounded-lg hover:bg-muted/20 transition-all duration-200 group cursor-pointer active:scale-[0.98] ${
              i < mockActivities.length - 1 ? "border-b border-border" : ""
            }`}
          >
            <div className="w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center text-sm flex-shrink-0">
              {typeIcons[item.type] || "📌"}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-foreground leading-snug">{item.title}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{item.subtitle}</div>
              <div className="flex items-center gap-1 mt-1">
                <Clock className="w-3 h-3 text-muted-foreground" />
                <span className="text-xs text-muted-foreground">{item.time}</span>
              </div>
            </div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${statusColors[item.status]}`}>
              {item.status}
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
}
