'use client';
import { Badge } from "@/components/ui/badge";
import { ShieldCheck, ShieldOff, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface Trader {
  id: string;
  user_id: string;
  store_name: string;
  verified: boolean;
  zone: string | null;
  created_at: string;
}

interface VerifiedTradersProps {
  traders: Trader[];
}

export function VerifiedTraders({ traders }: VerifiedTradersProps) {
  if (traders.length === 0) {
    return (
      <Card>
        <CardContent className="p-6">
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
            Verified Traders
          </h2>
          <div className="text-center py-8">
            <Users className="w-8 h-8 text-muted-foreground/50 mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">No traders yet</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardContent className="p-6">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-4">
          Verified Traders
        </h2>
        <div className="space-y-3">
          {traders.map((trader, index) => (
            <div
              key={trader.id}
              className="group flex items-center justify-between p-3 rounded-xl bg-muted/30 border border-border/50 transition-all duration-200 ease-out hover:bg-muted/50 hover:border-border/80"
              style={{
                animationDelay: `${index * 50}ms`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-lg bg-amber-500/10 flex items-center justify-center shrink-0 transition-transform duration-200 ease-out group-hover:scale-105">
                  <Users className="w-5 h-5 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground truncate">{trader.store_name}</div>
                  <div className="text-xs text-muted-foreground">
                    {trader.zone || "—"}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 ml-3">
                {trader.verified ? (
                  <Badge variant="outline" className="text-[10px] gap-1 text-brand-text border-brand-500/20">
                    <ShieldCheck className="w-3 h-3" /> Verified
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground">
                    <ShieldOff className="w-3 h-3" /> Pending
                  </Badge>
                )}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
