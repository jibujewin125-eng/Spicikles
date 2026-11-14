'use client';
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useGeolocation } from "@/lib/useGeolocation";
import { sanitize } from "@/lib/sanitize";
import { safeDateFormat } from "@/lib/utils";
import { BadgeCheck, Navigation, Send, ArrowLeft, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";

const COMMODITY_LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  turmeric: "Turmeric",
  nutmeg: "Nutmeg",
};

interface TraderDetail {
  id: string;
  store_name: string;
  verified: boolean;
  business_type: string | null;
  zone: string | null;
  address: string | null;
  distance_km: number | null;
  latitude: number | null;
  longitude: number | null;
  current_bids: { bid_id: string; commodity: string; bid_price_per_kg: number; active_until: string | null }[];
}

export default function TraderProfilePage() {
  const { id } = useParams();
  const router = useNavigationRouter();
  const geo = useGeolocation();
  const requestInputs = { id, lat: geo.lat, lng: geo.lng };
  const [trader, setTrader] = useState<TraderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [expressing, setExpressing] = useState<string | null>(null);
  const [lastRequestInputs, setLastRequestInputs] = useState(requestInputs);

  if (
    requestInputs.id !== lastRequestInputs.id ||
    requestInputs.lat !== lastRequestInputs.lat ||
    requestInputs.lng !== lastRequestInputs.lng
  ) {
    setLastRequestInputs(requestInputs);
    setLoading(true);
  }

  useEffect(() => {
    if (!id) return;
    fetch(`/api/traders/${id}?lat=${geo.lat}&lng=${geo.lng}`, { credentials: "include" })
      .then(r => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(d => setTrader(d))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [id, geo.lat, geo.lng]);

  const handleExpress = async (bidId: string) => {
    if (expressing) return;
    setExpressing(bidId);
    try {
      const res = await fetch("/api/traders/bids/express", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ trader_bid_id: bidId, yield_qty_kg: 1 }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/messages/inbox/${data.expression_id}`);
      }
    } catch {}
    setExpressing(null);
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Skeleton className="h-8 w-48 mb-6" />
        <Skeleton className="h-40 w-full mb-4" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (notFound || !trader) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-muted-foreground text-lg mb-4">Trader not found</p>
        <Button variant="outline" onClick={() => router.back()}>Go Back</Button>
      </div>
    );
  }

  const travelMin = trader.distance_km != null ? Math.round(trader.distance_km * 1.3 / 30 * 60) : null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <button onClick={() => router.back()} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <Card className="mb-6">
        <CardContent className="p-6">
        <div className="flex items-start gap-4">
          <div className="w-14 h-14 rounded-full bg-primary/20 flex items-center justify-center text-primary font-black text-lg flex-shrink-0">
            {(sanitize(trader.store_name) || "T").charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-foreground flex items-center gap-2">
              {sanitize(trader.store_name) || "Trader"}
              {trader.verified && <BadgeCheck className="w-5 h-5 text-primary" />}
            </h1>
            {trader.zone && (
              <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1.5">
                <Navigation className="w-3.5 h-3.5" />
                {sanitize(trader.zone)}
                {trader.distance_km != null && <span> · {trader.distance_km} km away</span>}
                {travelMin != null && <span className="text-muted-foreground/60"> · ~{travelMin} min drive</span>}
              </p>
            )}
            {trader.address && (
              <p className="text-sm text-muted-foreground mt-1">{sanitize(trader.address)}</p>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 mt-6">
          {trader.latitude != null && trader.longitude != null && (
            <Button variant="outline" className="flex-1" onClick={() => window.open(`https://www.google.com/maps/dir/?api=1&destination=${trader.latitude},${trader.longitude}`, "_blank")}>
              <Navigation className="w-4 h-4 mr-2" /> Navigate
            </Button>
          )}
        </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
        <h2 className="text-lg font-bold text-foreground mb-4">Active Bids</h2>
        {trader.current_bids.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active bids at the moment.</p>
        ) : (
          <div className="space-y-3">
            {trader.current_bids.map(bid => (
              <div key={bid.bid_id} className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border">
                <div>
                  <div className="font-bold text-foreground">
                    {COMMODITY_LABELS[bid.commodity] || bid.commodity}
                  </div>
                  <div className="text-xl font-black text-primary mt-0.5">
                    ₹{bid.bid_price_per_kg}<span className="text-sm font-medium text-muted-foreground">/kg</span>
                  </div>
                  {bid.active_until && (
                    <div className="text-xs text-muted-foreground mt-1">
                      Active until {safeDateFormat(bid.active_until)}
                    </div>
                  )}
                </div>
                <Button
                  size="sm"
                  onClick={() => handleExpress(bid.bid_id)}
                  disabled={expressing === bid.bid_id}
                >
                  {expressing === bid.bid_id ? (
                    <Loader2 className="w-4 h-4 animate-spin mr-1" />
                  ) : (
                    <Send className="w-4 h-4 mr-1" />
                  )}
                  Express Interest
                </Button>
              </div>
            ))}
          </div>
        )}
        </CardContent>
      </Card>
    </div>
  );
}
