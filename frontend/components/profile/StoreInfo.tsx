'use client';
import { MapPin, Phone, Store, ShieldCheck, ShieldOff } from "lucide-react";

interface StoreInfoProps {
  store_name: string;
  verified: boolean;
  address?: string | null;
  zone?: string | null;
  contact_phone?: string | null;
}

export function StoreInfo({ store_name, verified, address, zone, contact_phone }: StoreInfoProps) {
  return (
    <div className="bg-card rounded-2xl border border-border p-6 transition-all duration-200 ease-out hover:shadow-sm hover:border-border/80">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Store Information</h2>
        {verified ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-400">
            <ShieldCheck className="w-4 h-4" /> Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
            <ShieldOff className="w-4 h-4" /> Pending
          </span>
        )}
      </div>
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
            <Store className="w-4 h-4 text-primary" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Store Name</div>
            <div className="text-sm font-medium text-foreground">{store_name || "—"}</div>
          </div>
        </div>
        {address && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center">
              <MapPin className="w-4 h-4 text-muted-foreground" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Address</div>
              <div className="text-sm font-medium text-foreground">{address}</div>
            </div>
          </div>
        )}
        {zone && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center">
              <MapPin className="w-4 h-4 text-muted-foreground" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Zone</div>
              <div className="text-sm font-medium text-foreground">{zone}</div>
            </div>
          </div>
        )}
        {contact_phone && (
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-muted/50 flex items-center justify-center">
              <Phone className="w-4 h-4 text-muted-foreground" />
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Contact</div>
              <div className="text-sm font-medium text-foreground">{contact_phone}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
