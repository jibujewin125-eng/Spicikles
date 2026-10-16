"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sanitize } from "@/lib/sanitize";
import { X, MapPin, Star, Phone, Navigation } from "lucide-react";

interface FarmerInfoCardProps {
  farmer: {
    id: string;
    name: string;
    profileImage?: string | null;
    isVerified?: boolean;
    isPremium?: boolean;
    isOrganic?: boolean;
    isExportReady?: boolean;
    rating?: number | null;
    village?: string | null;
    district?: string | null;
    inventory?: { spice: string; quantity: number; price: number }[];
    coordinates?: { longitude: number; latitude: number };
  };
  onClose: () => void;
  onViewProfile: () => void;
}

export function FarmerInfoCard({ farmer, onClose, onViewProfile }: FarmerInfoCardProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  if (isMobile) {
    return (
      <div className="absolute bottom-0 left-0 right-0 z-[1000] animate-in slide-in-from-bottom duration-300">
        <Card className="rounded-t-2xl rounded-b-none border-border bg-card shadow-2xl max-h-[70vh] overflow-y-auto">
          <div className="p-4">
            <div className="w-12 h-1.5 bg-muted rounded-full mx-auto mb-4" />
            <CardContent farmer={farmer} onClose={onClose} onViewProfile={onViewProfile} />
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="absolute top-4 right-4 z-[1000] w-80 animate-in slide-in-from-right duration-300">
      <Card className="border-border bg-card shadow-2xl overflow-hidden">
        <CardContent farmer={farmer} onClose={onClose} onViewProfile={onViewProfile} />
      </Card>
    </div>
  );
}

function CardContent({ farmer, onClose, onViewProfile }: FarmerInfoCardProps) {
  return (
    <>
      <div className="relative h-24 bg-gradient-to-br from-primary/80 to-primary rounded-t-xl overflow-hidden">
        <div className="absolute inset-0 bg-black/20" />
        <button
          onClick={onClose}
          className="absolute top-3 right-3 w-8 h-8 bg-black/20 backdrop-blur-sm rounded-full flex items-center justify-center text-white hover:bg-black/40 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="p-4 -mt-8 relative z-10">
        <div className="flex items-start gap-3">
          <Avatar className="w-14 h-14 bg-card shadow-lg border-2 border-card flex-shrink-0">
            {farmer.profileImage && (
              <AvatarImage src={sanitize(farmer.profileImage)} alt={sanitize(farmer.name)} />
            )}
            <AvatarFallback className="bg-card text-xl font-bold text-primary">
              {sanitize(farmer.name).charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h2 className="text-lg font-bold text-foreground truncate flex items-center gap-1.5">
              {sanitize(farmer.name)}
              {farmer.isVerified && (
                <svg className="w-4 h-4 text-primary flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M6.267 3.455a3.066 3.066 0 001.745-.723 3.066 3.066 0 013.976 0 3.066 3.066 0 001.745.723 3.066 3.066 0 012.812 2.812c.051.643.304 1.254.723 1.745a3.066 3.066 0 010 3.976 3.066 3.066 0 00-.723 1.745 3.066 3.066 0 01-2.812 2.812 3.066 3.066 0 00-1.745.723 3.066 3.066 0 01-3.976 0 3.066 3.066 0 00-1.745-.723 3.066 3.066 0 01-2.812-2.812 3.066 3.066 0 00-.723-1.745 3.066 3.066 0 010-3.976 3.066 3.066 0 00.723-1.745 3.066 3.066 0 012.812-2.812zm7.44 5.252a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                </svg>
              )}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              {sanitize(farmer.village || "Kerala")}, {sanitize(farmer.district || "India")}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 mt-3">
          {farmer.isOrganic && <Badge variant="outline" className="text-xs border-green-500/30 text-green-600 dark:text-green-400">Organic</Badge>}
          {farmer.isExportReady && <Badge variant="outline" className="text-xs border-blue-500/30 text-blue-600 dark:text-blue-400">Export</Badge>}
          {farmer.isPremium && <Badge variant="outline" className="text-xs border-amber-500/30 text-amber-600 dark:text-amber-400">Premium</Badge>}
        </div>

        <div className="grid grid-cols-2 gap-3 mt-4">
          <div className="bg-muted/50 p-2.5 rounded-lg text-center">
            <p className="text-xs text-muted-foreground">Rating</p>
            <p className="text-sm font-bold text-foreground flex items-center justify-center gap-0.5">
              {farmer.rating ? `${farmer.rating}` : "N/A"}
              {farmer.rating && <Star className="w-3 h-3 fill-amber-400 text-amber-400" />}
            </p>
          </div>
          <div className="bg-muted/50 p-2.5 rounded-lg text-center">
            <p className="text-xs text-muted-foreground">Items</p>
            <p className="text-sm font-bold text-foreground">{farmer.inventory?.length || 0}</p>
          </div>
        </div>

        {farmer.inventory && farmer.inventory.length > 0 && (
          <div className="mt-4">
            <h3 className="text-xs font-bold text-foreground mb-2 uppercase tracking-wider">Available Spices</h3>
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {farmer.inventory.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center py-1.5 border-b border-border last:border-0 text-xs">
                  <span className="font-medium text-foreground">{sanitize(item.spice)}</span>
                  <div className="text-right">
                    <span className="font-bold text-foreground">₹{item.price}/kg</span>
                    <span className="text-muted-foreground ml-1.5">{item.quantity}kg</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 space-y-2">
          <Button onClick={onViewProfile} className="w-full" size="sm">
            View Full Profile
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <a
              href={`tel:${farmer.coordinates?.latitude ? "+910000000000" : ""}`}
              className="inline-flex items-center justify-center gap-1.5 py-2 border border-border rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Phone className="w-3.5 h-3.5" /> Call
            </a>
            <a
              href={`https://www.google.com/maps/dir/?api=1&destination=${farmer.coordinates?.latitude || 0},${farmer.coordinates?.longitude || 0}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 py-2 border border-border rounded-lg text-xs font-medium text-foreground hover:bg-muted transition-colors"
            >
              <Navigation className="w-3.5 h-3.5" /> Navigate
            </a>
          </div>
        </div>
      </div>
    </>
  );
}
