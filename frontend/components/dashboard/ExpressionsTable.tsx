'use client';
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Eye, Users } from "lucide-react";

interface Expression {
  id: string;
  farmerName: string;
  commodity: string;
  quantityKg: number;
  pricePerKg: number;
  status: "new" | "viewed" | "accepted" | "rejected";
  timeAgo: string;
  location: string;
}

const mockExpressions: Expression[] = [
  { id: "1", farmerName: "Rajesh Kumar", commodity: "cardamom", quantityKg: 500, pricePerKg: 2450, status: "new", timeAgo: "12 min ago", location: "Idukki" },
  { id: "2", farmerName: "Meena Devi", commodity: "turmeric", quantityKg: 200, pricePerKg: 180, status: "new", timeAgo: "3 hrs ago", location: "Wayanad" },
  { id: "3", farmerName: "Suresh Babu", commodity: "nutmeg", quantityKg: 800, pricePerKg: 850, status: "viewed", timeAgo: "5 hrs ago", location: "Kottayam" },
  { id: "4", farmerName: "Arun Nair", commodity: "black_pepper", quantityKg: 350, pricePerKg: 620, status: "accepted", timeAgo: "Yesterday", location: "Wayanad" },
  { id: "5", farmerName: "Priya Menon", commodity: "cardamom", quantityKg: 150, pricePerKg: 2400, status: "new", timeAgo: "Yesterday", location: "Idukki" },
  { id: "6", farmerName: "Joseph Thomas", commodity: "black_pepper", quantityKg: 1000, pricePerKg: 630, status: "viewed", timeAgo: "2 days ago", location: "Kannur" },
];

const statusConfig: Record<string, { label: string; className: string }> = {
  new: { label: "New", className: "bg-primary/10 text-primary" },
  viewed: { label: "Viewed", className: "bg-muted/50 text-muted-foreground" },
  accepted: { label: "Accepted", className: "bg-green-500/10 text-green-400" },
  rejected: { label: "Rejected", className: "bg-red-500/10 text-red-400" },
};

const commodityEmoji: Record<string, string> = {
  cardamom: "🌿",
  black_pepper: "🌶️",
  nutmeg: "🫒",
  turmeric: "🟡",
};

export function ExpressionsTable({ loading }: { loading?: boolean }) {
  if (loading) {
    return (
      <Card className="p-5 border-border bg-card">
        <Skeleton className="h-5 w-40 mb-4" />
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
    <Card className="border-border bg-card overflow-hidden card-hover">
      <div className="p-5 pb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          Farmer Expressions
        </h3>
        <Badge variant="outline" className="text-xs border-primary/30 text-primary">
          {mockExpressions.length} Total
        </Badge>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-muted/30 border-y border-border text-muted-foreground text-xs uppercase tracking-wider">
              <th className="px-5 py-3 font-semibold">Farmer</th>
              <th className="px-5 py-3 font-semibold">Commodity</th>
              <th className="px-5 py-3 font-semibold">Qty (kg)</th>
              <th className="px-5 py-3 font-semibold">Price/kg</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3 font-semibold">Time</th>
              <th className="px-5 py-3 font-semibold text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {mockExpressions.map((expr) => {
              const cfg = statusConfig[expr.status];
              return (
                <tr key={expr.id} className="hover:bg-muted/20 transition-all duration-200 cursor-pointer active:scale-[0.99]">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                        {expr.farmerName.charAt(0)}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">{expr.farmerName}</div>
                        <div className="text-xs text-muted-foreground">{expr.location}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <span className="text-sm text-foreground capitalize">
                      {commodityEmoji[expr.commodity] || "🌿"} {expr.commodity.replace("_", " ")}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-sm font-medium text-foreground">{expr.quantityKg.toLocaleString()}</td>
                  <td className="px-5 py-3 text-sm font-bold text-foreground">₹{expr.pricePerKg.toLocaleString()}</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold ${cfg.className}`}>
                      {cfg.label}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-xs text-muted-foreground">{expr.timeAgo}</td>
                  <td className="px-5 py-3 text-right">
                    <Button variant="ghost" size="sm" className="h-10 text-xs px-3 active:scale-95 transition-all duration-200">
                      <Eye className="w-3.5 h-3.5" /> View
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
