'use client';
import { useEffect, useState, useMemo, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, MapPin, Navigation } from "lucide-react";
import { sanitize } from "@/lib/sanitize";
import { useGeolocation } from "@/lib/useGeolocation";

const DEFAULT_CENTER: [number, number] = [10.0, 76.5];
const ZOOM = 11;

function createTraderIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="width:32px;height:32px;border-radius:50%;background:var(--cardamom);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
    </div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
    popupAnchor: [0, -32],
  });
}

function createUserIcon(): L.DivIcon {
  return L.divIcon({
    className: "",
    html: `<div style="width:20px;height:20px;border-radius:50%;background:var(--turmeric);border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.3);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export default function TraderMapView() {
  const geo = useGeolocation();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const [traders, setTraders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedTrader, setSelectedTrader] = useState<any>(null);

  const userCenter: [number, number] = useMemo(
    () => [parseFloat(geo.lat), parseFloat(geo.lng)],
    [geo.lat, geo.lng]
  );

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, {
      center: userCenter,
      zoom: ZOOM,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    mapInstance.current = map;

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, [loading]);

  useEffect(() => {
    if (!mapInstance.current) return;
    mapInstance.current.flyTo(userCenter, ZOOM, { duration: 1.5 });

    const userIcon = createUserIcon();
    L.marker(userCenter, { icon: userIcon })
      .addTo(mapInstance.current)
      .bindPopup("<strong>Your Location</strong>");
  }, [userCenter]);

  useEffect(() => {
    const params = new URLSearchParams({ lat: geo.lat, lng: geo.lng, radius: "200" });
    fetch(`/api/traders/nearby?${params}`, { credentials: "include" })
      .then((r) => r.json())
      .then((d) => setTraders(Array.isArray(d) ? d : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [geo.lat, geo.lng]);

  useEffect(() => {
    if (!mapInstance.current || traders.length === 0) return;

    const traderIcon = createTraderIcon();
    const markers: L.Marker[] = [];

    traders.forEach((tr: any) => {
      if (tr.latitude == null || tr.longitude == null) return;
      const pos: L.LatLngExpression = [parseFloat(tr.latitude), parseFloat(tr.longitude)];
      const marker = L.marker(pos, { icon: traderIcon })
        .addTo(mapInstance.current!)
        .bindPopup(
          `<div style="font-size:14px">
            <strong>${sanitize(tr.store_name) || "Trader"}</strong><br/>
            ${sanitize(tr.commodity)} — ₹${tr.bid_price_per_kg}/kg<br/>
            ${tr.distance_km ? `${tr.distance_km} km away` : sanitize(tr.zone) || "Kerala"}
          </div>`
        );
      marker.on("click", () => setSelectedTrader(tr));
      markers.push(marker);
    });

    return () => {
      markers.forEach((m) => m.remove());
    };
  }, [traders]);

  if (loading) {
    return (
      <div className="h-[60vh] flex items-center justify-center bg-card rounded-2xl border border-border">
        <div className="text-center text-muted-foreground space-y-4">
          <div className="w-12 h-12 rounded-full bg-muted/30 animate-pulse mx-auto" />
          <div className="h-4 w-3/5 bg-muted/30 animate-pulse rounded mx-auto" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl overflow-hidden border border-border">
      <div className="h-[60vh] relative">
        <div ref={mapRef} className="h-full w-full" />

        {traders.length > 0 && (
          <div className="absolute top-4 left-4 z-[1000]">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card/90 backdrop-blur-sm border border-border text-xs font-bold text-foreground shadow-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-primary live-pulse" />
              <Users className="w-3 h-3" /> {traders.length} traders nearby
            </span>
          </div>
        )}

        {selectedTrader && (
          <div className="absolute bottom-4 left-4 right-4 z-[1000]">
            <div className="bg-card/95 backdrop-blur-sm border border-border rounded-xl p-4 shadow-xl">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary font-black text-sm">
                    {(sanitize(selectedTrader.store_name) || "T").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-bold text-foreground">{sanitize(selectedTrader.store_name) || "Trader"}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Navigation className="w-3 h-3" />
                      {selectedTrader.distance_km ? `${selectedTrader.distance_km} km` : sanitize(selectedTrader.zone) || "Kerala"}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedTrader(null)}
                  className="text-muted-foreground hover:text-foreground text-xs"
                >
                  Close
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <span className="inline-flex px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold">
                  {sanitize(selectedTrader.commodity)} — ₹{selectedTrader.bid_price_per_kg}/kg
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
