'use client';
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Shield, Crown, Sprout, TrendingUp } from "lucide-react";

interface ProfileHeaderProps {
  name: string;
  email: string;
  role: string;
  tier: string;
  created_at: string;
}

export function ProfileHeader({ name, email, role, tier, created_at }: ProfileHeaderProps) {
  const roleConfig: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
    farmer: { icon: <Sprout className="w-3.5 h-3.5" />, color: "text-emerald-400", label: "Farmer" },
    trader: { icon: <TrendingUp className="w-3.5 h-3.5" />, color: "text-amber-400", label: "Trader" },
    admin: { icon: <Shield className="w-3.5 h-3.5" />, color: "text-blue-400", label: "Admin" },
  };

  const rc = roleConfig[role] || roleConfig.farmer;
  const memberSince = new Date(created_at).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

  return (
    <div className="group bg-card rounded-2xl border border-border p-6 transition-all duration-200 ease-out hover:shadow-sm hover:border-border/80">
      <div className="flex items-center gap-5">
        <Avatar className="w-16 h-16 transition-transform duration-200 ease-out group-hover:scale-105">
          <AvatarFallback className="bg-primary text-primary-foreground text-2xl font-bold">
            {name?.charAt(0)?.toUpperCase() || "U"}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-foreground truncate">{name || "User"}</h1>
          <p className="text-sm text-muted-foreground truncate">{email}</p>
          <div className="flex items-center gap-2 mt-2">
            <Badge variant="secondary" className={`text-xs gap-1 ${rc.color}`}>
              {rc.icon} {rc.label}
            </Badge>
            {tier === "premium" && (
              <Badge variant="default" className="text-xs gap-1 text-amber-400">
                <Crown className="w-3 h-3" /> Premium
              </Badge>
            )}
          </div>
        </div>
      </div>
      <div className="mt-4 pt-4 border-t border-border">
        <p className="text-xs text-muted-foreground">
          Member since <span className="font-medium text-foreground">{memberSince}</span>
        </p>
      </div>
    </div>
  );
}
