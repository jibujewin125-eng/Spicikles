'use client';
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Skeleton } from "@/components/ui/skeleton";
import { Users, MapPin, Search, X, LocateFixed, Star, Clock, ShieldCheck, Phone } from "lucide-react";
import { sanitize } from "@/lib/sanitize";
import { useGeolocation } from "@/lib/useGeolocation";
import { api, isOfflineError } from "@/lib/api";
import { createPortal } from "react-dom";

// Helper for classnames (avoids missing cn import issues)
function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

interface Trader {
  id: string;
  trader_id?: string;
  store_name: string;
  commodity: string;
  bid_price_per_kg: number | null;
  distance_km: number | null;
  active_until: string | null;
  latitude: number | null;
  longitude: number | null;
  zone: string;
  address: string | null;
  verified?: boolean;
}

const DEFAULT_CENTER: [number, number] = [10.0, 76.5];
const ZOOM = 12;

function generateTraderMarkerHTML(tr: Trader, isSelected: boolean): string {
  const price = tr.bid_price_per_kg ? `₹${Math.round(tr.bid_price_per_kg)}` : 'Buy';
  const commodity = tr.commodity || 'Spices';
  const initial = sanitize(tr.store_name)?.charAt(0).toUpperCase() || 'T';
  const scale = isSelected ? 'transform: scale(1.15); z-index: 1000;' : '';
  const borderColor = isSelected ? 'border: 2px solid var(--primary);' : 'border: 1px solid #e5e7eb;';
  
  return `
    <div style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); ${scale}">
      <div style="display: flex; align-items: center; gap: 8px; background: var(--card, white); padding: 6px 12px 6px 6px; border-radius: 9999px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); ${borderColor} transition: all 0.2s;">
        <div style="position: relative;">
          <div style="width: 32px; height: 32px; border-radius: 50%; background: color-mix(in srgb, var(--primary) 15%, transparent); display: flex; align-items: center; justify-content: center; color: var(--primary); font-weight: 800; font-size: 14px;">
            ${initial}
          </div>
          ${tr.verified === true ? '<div style="position: absolute; bottom: -2px; right: -2px; width: 14px; height: 14px; background: #22c55e; border-radius: 50%; border: 2px solid var(--card, white); display: flex; align-items: center; justify-content: center; color: white; font-size: 9px;">✓</div>' : ''}
        </div>
        <div style="display: flex; flex-direction: column; padding-right: 4px;">
          <span style="font-size: 13px; font-weight: 800; color: var(--foreground, #111827); line-height: 1.1;">${price}<span style="font-size: 10px; font-weight: 600; opacity: 0.7;">/kg</span></span>
          <span style="font-size: 10px; color: var(--muted-foreground, #6b7280); line-height: 1.1; margin-top: 1px; font-weight: 600;">${commodity}</span>
        </div>
      </div>
      <div style="position: absolute; left: 50%; transform: translateX(-50%) rotate(45deg); top: calc(100% - 4px); width: 10px; height: 10px; background: var(--card, white); box-shadow: 2px 2px 4px rgba(0,0,0,0.1); ${isSelected ? 'border-bottom: 2px solid var(--primary); border-right: 2px solid var(--primary);' : 'border-bottom: 1px solid #e5e7eb; border-right: 1px solid #e5e7eb;'}"></div>
    </div>
  `;
}

function generateClusterHTML(count: number): string {
  return `
    <div style="cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);">
      <div style="width: 48px; height: 48px; border-radius: 50%; background: var(--primary, #22c55e); color: white; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 16px; box-shadow: 0 4px 12px rgb(var(--brand-strong-rgb) / 0.4); border: 3px solid var(--card, white);">
        ${count}
      </div>
    </div>
  `;
}

function StatCard({ icon, label, value }: { icon: React.ReactNode, label: string, value: string }) {
  return (
    <div className="bg-card border border-border rounded-xl p-3 flex flex-col items-center text-center shadow-sm">
      <div className="text-primary mb-1">{icon}</div>
      <div className="text-sm font-bold text-foreground">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function TraderBottomSheet({ trader, onClose }: { trader: Trader, onClose: () => void }) {
  return (
    <div 
      className="fixed inset-x-0 bottom-0 z-[2000] p-4 pb-8 pointer-events-none"
      style={{ animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
    >
      <div 
        className="max-w-2xl mx-auto bg-card border border-border rounded-2xl shadow-2xl overflow-hidden pointer-events-auto"
        style={{ animation: 'fadeIn 0.3s ease-out forwards' }}
      >
        <div className="p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary font-black text-2xl shadow-sm">
                  {trader.store_name?.charAt(0).toUpperCase() || 'T'}
                </div>
                {trader.verified && (
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 rounded-full border-2 border-card flex items-center justify-center text-white">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-xl font-bold text-foreground">{trader.store_name || 'Spice Trader'}</h3>
                <div className="flex items-center gap-2 mt-1 text-sm text-muted-foreground">
                  <MapPin className="w-4 h-4" />
                  <span>{trader.distance_km ? `${trader.distance_km} km away` : trader.zone || 'Kerala'}</span>
                  <span className="w-1 h-1 rounded-full bg-muted-foreground/50" />
                  <span className="flex items-center gap-1 text-green-600 font-semibold">
                    <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    Buying Now
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-muted transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard icon={<Star className="w-4 h-4" />} label="Rating" value="4.8 (124)" />
            <StatCard icon={<Clock className="w-4 h-4" />} label="Response" value="< 15 min" />
            <StatCard icon={<ShieldCheck className="w-4 h-4" />} label="Trades" value="250+" />
            <StatCard icon={<MapPin className="w-4 h-4" />} label="Zone" value={trader.zone || 'Local'} />
          </div>

          <div className="mt-5 bg-muted/50 rounded-xl p-4 border border-border/50">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Active Bid</div>
            <div className="flex items-center justify-between">
              <div>
                <div className="text-lg font-bold text-foreground">{trader.commodity}</div>
                <div className="text-sm text-muted-foreground">Premium Quality • Verified Source</div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-black text-primary">₹{Math.round(trader.bid_price_per_kg || 0)}</div>
                <div className="text-xs font-semibold text-muted-foreground">per kg</div>
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-col sm:flex-row gap-3">
            <button className="flex-1 flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-xl font-bold shadow-lg hover:opacity-90 transition-opacity">
              <Phone className="w-4 h-4" />
              Contact Trader
            </button>
            <button className="flex-1 flex items-center justify-center gap-2 bg-muted text-foreground px-6 py-3 rounded-xl font-bold hover:bg-muted/80 transition-colors">
              View Profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TraderMapView() {
  const geo = useGeolocation();
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersLayer = useRef<L.LayerGroup | null>(null);
  const lastFetchedCenter = useRef<[number, number]>(DEFAULT_CENTER);
  
  // Refs to prevent stale closures in Leaflet event listeners
  const filteredTradersRef = useRef<Trader[]>([]);
  const selectedTraderRef = useRef<Trader | null>(null);
  
  const [traders, setTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [selectedTrader, setSelectedTrader] = useState<Trader | null>(null);
  const [showSearchArea, setShowSearchArea] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');

  const userCenter: [number, number] = useMemo(() => {
    const lat = parseFloat(geo.lat);
    const lng = parseFloat(geo.lng);
    if (isNaN(lat) || isNaN(lng)) return DEFAULT_CENTER;
    return [lat, lng];
  }, [geo.lat, geo.lng]);

  // Filter traders locally for instant UX
  const filteredTraders = useMemo(() => {
    return traders.filter(tr => {
      if (activeFilter === 'Verified') return tr.verified === true;
      if (activeFilter === 'Cardamom') return tr.commodity?.toLowerCase().includes('cardamom');
      if (activeFilter === 'Pepper') return tr.commodity?.toLowerCase().includes('pepper');
      if (activeFilter === 'Turmeric') return tr.commodity?.toLowerCase().includes('turmeric');
      if (activeFilter === '< 10km') return (tr.distance_km || 0) <= 10;
      return true;
    });
  }, [traders, activeFilter]);

  useEffect(() => { filteredTradersRef.current = filteredTraders; }, [filteredTraders]);
  useEffect(() => { selectedTraderRef.current = selectedTrader; }, [selectedTrader]);

  const redrawMarkers = useCallback(() => {
    if (!mapInstance.current || !markersLayer.current) return;
    const map = mapInstance.current;
    markersLayer.current.clearLayers();

    const currentTraders = filteredTradersRef.current;
    // Dynamic grid size based on zoom for intelligent clustering
    const gridSize = map.getZoom() > 13 ? 60 : 80;
    const clusters = new Map<string, { traders: Trader[]; sumLat: number; sumLng: number }>();

    currentTraders.forEach(tr => {
      if (!tr.latitude || !tr.longitude) return;
      const point = map.latLngToContainerPoint([tr.latitude, tr.longitude]);
      const key = `${Math.floor(point.x / gridSize)}-${Math.floor(point.y / gridSize)}`;
      
      if (!clusters.has(key)) {
        clusters.set(key, { traders: [], sumLat: 0, sumLng: 0 });
      }
      const c = clusters.get(key)!;
      c.traders.push(tr);
      c.sumLat += tr.latitude;
      c.sumLng += tr.longitude;
    });

    Array.from(clusters.values()).forEach(c => {
      const avgLat = c.sumLat / c.traders.length;
      const avgLng = c.sumLng / c.traders.length;
      const latlng: L.LatLngExpression = [avgLat, avgLng];

      if (c.traders.length > 1) {
        const icon = L.divIcon({
          className: '',
          html: generateClusterHTML(c.traders.length),
          iconSize: [48, 48],
          iconAnchor: [24, 24]
        });
        L.marker(latlng, { icon })
          .addTo(markersLayer.current!)
          .on('click', () => {
             map.flyTo(latlng, map.getZoom() + 2, { duration: 0.8 });
          });
      } else {
        const tr = c.traders[0];
        const isSelected = selectedTraderRef.current?.id === tr.id;
        const icon = L.divIcon({
          className: '',
          html: generateTraderMarkerHTML(tr, isSelected),
          iconSize: [120, 60],
          iconAnchor: [60, 60]
        });
        L.marker(latlng, { icon })
          .addTo(markersLayer.current!)
          .on('click', () => setSelectedTrader(tr));
      }
    });
  }, []);

  // Trigger redraw when state changes
  useEffect(() => {
    redrawMarkers();
  }, [filteredTraders, selectedTrader, redrawMarkers]);

  const fetchTraders = useCallback(async (lat: number, lng: number) => {
    setLoading(true);
    setOffline(false);
    try {
      const params = new URLSearchParams({ lat: lat.toString(), lng: lng.toString(), radius: "200" });
      const data = await api.get<Trader[]>(`/traders/nearby?${params.toString()}`);
      setTraders(Array.isArray(data) ? data : []);
    } catch (err) {
      if (isOfflineError(err)) {
        setOffline(true);
        setTraders([]);
      } else {
        console.error("Failed to fetch traders", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch traders independently — decoupled from map init so loading can clear
  useEffect(() => {
    fetchTraders(userCenter[0], userCenter[1]);
  }, [userCenter, fetchTraders]);

  // Initialize map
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
    markersLayer.current = L.layerGroup().addTo(map);
    mapInstance.current = map;
    lastFetchedCenter.current = userCenter;

    map.on('moveend', () => {
      const center = map.getCenter();
      const last = lastFetchedCenter.current;
      const distance = map.distance([center.lat, center.lng], [last[0], last[1]]);
      if (distance > 500) {
        setShowSearchArea(true);
      }
      redrawMarkers();
    });

    map.on('zoomend', () => {
      redrawMarkers();
    });

    // User marker
    const userIcon = L.divIcon({
      className: '',
      html: `<div style="width:24px;height:24px;border-radius:50%;background:var(--turmeric, #eab308);border:4px solid #fff;box-shadow:0 0 0 2px var(--turmeric, #eab308), 0 4px 12px rgba(0,0,0,.3);animation: spicikles-pulse 2s infinite;"></div>`,
      iconSize: [24, 24],
      iconAnchor: [12, 12],
    });
    L.marker(userCenter, { icon: userIcon })
      .addTo(map)
      .bindPopup("<strong>Your Location</strong>");

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, [userCenter, fetchTraders, redrawMarkers, loading]);

  const handleSearchArea = () => {
    if (!mapInstance.current) return;
    const center = mapInstance.current.getCenter();
    lastFetchedCenter.current = [center.lat, center.lng];
    fetchTraders(center.lat, center.lng);
    setShowSearchArea(false);
  };

  const handleLocateMe = () => {
    if (!mapInstance.current) return;
    mapInstance.current.flyTo(userCenter, ZOOM, { duration: 1.5 });
    lastFetchedCenter.current = userCenter;
    fetchTraders(userCenter[0], userCenter[1]);
    setShowSearchArea(false);
  };

  if (loading && traders.length === 0) {
    return (
      <div className="h-[70vh] md:h-[80vh] flex items-center justify-center bg-card rounded-2xl border border-border">
        <div className="text-center text-muted-foreground space-y-4">
          <Skeleton className="w-12 h-12 rounded-full mx-auto" />
          <Skeleton className="h-4 w-3/5 mx-auto" />
        </div>
      </div>
    );
  }

  if (offline && traders.length === 0) {
    return (
      <div className="h-[70vh] md:h-[80vh] flex items-center justify-center bg-card rounded-2xl border border-border">
        <div className="text-center text-muted-foreground space-y-4 px-6">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
            <MapPin className="w-8 h-8 text-muted-foreground/50" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Unable to connect</h3>
          <p className="text-sm max-w-xs">The market server is temporarily unavailable. Please try again in a moment.</p>
          <button
            onClick={() => fetchTraders(userCenter[0], userCenter[1])}
            className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:opacity-90 transition-opacity"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        @keyframes spicikles-pulse {
          0% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0.7); }
          70% { box-shadow: 0 0 0 10px rgba(234, 179, 8, 0); }
          100% { box-shadow: 0 0 0 0 rgba(234, 179, 8, 0); }
        }
        @keyframes slideUp {
          from { transform: translateY(100%); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes slideDown {
          from { transform: translateY(-20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .leaflet-container {
          background: #f8fafc;
          font-family: inherit;
        }
        .leaflet-popup-content-wrapper {
          border-radius: 12px;
          box-shadow: 0 10px 25px rgba(0,0,0,0.1);
        }
        .scrollbar-hide::-webkit-scrollbar { display: none; }
        .scrollbar-hide { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      <div className="bg-card rounded-2xl overflow-hidden border border-border shadow-lg">
        <div className="h-[70vh] md:h-[80vh] relative">
          <div ref={mapRef} className="h-full w-full" />

          {/* Map Controls Overlay */}
          <div className="absolute top-4 left-4 right-4 z-[1000] flex flex-col gap-3 pointer-events-none">
            <div className="flex items-center gap-3 pointer-events-auto">
              <div className="flex-1 max-w-md relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search commodity or trader..."
                  className="w-full pl-9 pr-4 py-3 bg-card/95 backdrop-blur-md border border-border rounded-xl shadow-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>
              <button
                onClick={handleLocateMe}
                className="p-3 bg-card/95 backdrop-blur-md border border-border rounded-xl shadow-lg hover:bg-card transition-colors"
                aria-label="Locate me"
              >
                <LocateFixed className="w-5 h-5 text-foreground" />
              </button>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 pointer-events-auto scrollbar-hide">
              {['All', 'Verified', 'Cardamom', 'Pepper', 'Turmeric', '< 10km'].map(filter => (
                <button
                  key={filter}
                  onClick={() => setActiveFilter(filter)}
                  className={cn(
                    "px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap shadow-sm border transition-all",
                    activeFilter === filter
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card/95 backdrop-blur-md text-foreground border-border hover:bg-card"
                  )}
                >
                  {filter}
                </button>
              ))}
            </div>

            {showSearchArea && (
              <div className="flex justify-center pointer-events-auto" style={{ animation: 'slideDown 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}>
                <button
                  onClick={handleSearchArea}
                  className="px-6 py-3 bg-primary text-primary-foreground rounded-full font-bold shadow-xl hover:opacity-90 transition-opacity flex items-center gap-2"
                >
                  <Search className="w-4 h-4" />
                  Search this area
                </button>
              </div>
            )}
          </div>

          {traders.length > 0 && !loading && (
            <div className="absolute bottom-4 left-4 z-[1000] pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card/90 backdrop-blur-sm border border-border text-xs font-bold text-foreground shadow-lg">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                <Users className="w-3 h-3" /> {filteredTraders.length} traders nearby
              </span>
            </div>
          )}
        </div>
      </div>

      {selectedTrader && createPortal(
        <TraderBottomSheet trader={selectedTrader} onClose={() => setSelectedTrader(null)} />,
        document.body
      )}
    </>
  );
}
