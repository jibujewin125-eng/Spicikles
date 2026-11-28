'use client';
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Shield, Sprout, TrendingUp } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { resolveUploadUrl } from "@/lib/backend-origin";

interface ProfileHeaderProps {
  name: string;
  email: string;
  role: string;
  avatar_url?: string | null;
  created_at: string;
}

export function ProfileHeader({ name, email, role, avatar_url, created_at }: ProfileHeaderProps) {
  const roleConfig: Record<string, { icon: React.ReactNode; color: string; label: string }> = {
    farmer: { icon: <Sprout className="w-3.5 h-3.5" />, color: "text-brand-text", label: "Farmer" },
    trader: { icon: <TrendingUp className="w-3.5 h-3.5" />, color: "text-amber-400", label: "Trader" },
    admin: { icon: <Shield className="w-3.5 h-3.5" />, color: "text-blue-400", label: "Admin" },
  };

  const rc = roleConfig[role] || roleConfig.farmer;
  const memberSince = new Date(created_at).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

  return (
    <Card className="group transition-all duration-200 ease-out hover:border-border/80">
      <CardContent className="p-6">
        <div className="flex items-center gap-5">
          <Avatar className="w-16 h-16 transition-transform duration-200 ease-out group-hover:scale-105">
            {avatar_url && <AvatarImage src={resolveUploadUrl(avatar_url)} alt={name} />}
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
            </div>
          </div>
        </div>
        <div className="mt-4 pt-4 border-t border-border">
          <p className="text-xs text-muted-foreground">
            Member since <span className="font-medium text-foreground">{memberSince}</span>
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
