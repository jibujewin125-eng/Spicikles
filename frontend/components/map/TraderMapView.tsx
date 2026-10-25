'use client';
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import { Users, MapPin, Search, X, LocateFixed, ShieldCheck, Phone, MapPinned } from "lucide-react";
import { sanitize } from "@/lib/sanitize";
import { useGeolocation } from "@/lib/useGeolocation";
import { api, isOfflineError } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { NEARBY_TRADER_RADIUS_KM } from "@/lib/nearby";
import { CityLocationInput, EMPTY_LOCATION, type TraderLocationState } from "@/components/map/CityLocationInput";
import { createPortal } from "react-dom";

// Helper for classnames (avoids missing cn import issues)
function cn(...classes: (string | boolean | undefined)[]) {
  return classes.filter(Boolean).join(' ');
}

interface Trader {
  id: string;
  trader_id?: string;
  store_name: string;
  // Bids are optional on the map now: a trader who shared a location is
  // discoverable even with no live bid, so these can be null.
  commodity: string | null;
  bid_price_per_kg: number | null;
  bid_active?: boolean;
  distance_km: number | null;
  active_until: string | null;
  latitude: number | null;
  longitude: number | null;
  zone: string;
  address: string | null;
  verified?: boolean;
  // City-level location surface (server-curated; see CityLocationInput).
  place_label?: string | null;
  landmark_note?: string | null;
  approximate?: boolean;
}

const DEFAULT_CENTER: [number, number] = [10.0, 76.5];
const ZOOM = 12;

/** Central Kerala fallback; also parses any cached/geolocated position safely. */
function parseCenter(lat: string, lng: string): [number, number] {
  const la = parseFloat(lat);
  const ln = parseFloat(lng);
  return Number.isNaN(la) || Number.isNaN(ln) ? DEFAULT_CENTER : [la, ln];
}

function generateTraderMarkerHTML(tr: Trader, isSelected: boolean): string {
  // A live bid is optional. Showing "Buy/kg" for a trader with no bid implied
  // a purchase that does not exist; those markers identify the trader instead.
  const hasActiveBid = tr.bid_active === true && tr.bid_price_per_kg != null;
  const price = hasActiveBid ? `₹${Math.round(tr.bid_price_per_kg ?? 0)}` : 'Trader';
  const commodity = hasActiveBid ? (tr.commodity || 'Spices') : 'No active bid';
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
          <span style="font-size: 13px; font-weight: 800; color: var(--foreground, #111827); line-height: 1.1;">${price}${hasActiveBid ? '<span style="font-size: 10px; font-weight: 600; opacity: 0.7;">/kg</span>' : ''}</span>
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
  // The sheet is white in both themes; tokens would flip this tile dark again.
  return (
    <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 flex flex-col items-center text-center">
      <div className="text-primary mb-1">{icon}</div>
      <div className="text-sm font-bold text-gray-900">{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  );
}

function TraderBottomSheet({ trader, onClose }: { trader: Trader, onClose: () => void }) {
  const router = useNavigationRouter();
  const profileHref = `/traders/${trader.trader_id || trader.id}`;
  return (
    <div 
      className="fixed inset-x-0 bottom-0 z-[2000] p-4 pb-8 pointer-events-none"
      style={{ animation: 'slideUp 0.3s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
    >
      <div 
        className="max-w-2xl mx-auto bg-white border border-gray-200 rounded-2xl shadow-2xl overflow-hidden pointer-events-auto"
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
                  <div className="absolute -bottom-1 -right-1 w-6 h-6 bg-green-500 rounded-full border-2 border-white flex items-center justify-center text-white">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                )}
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">{trader.store_name || 'Spice Trader'}</h3>
                <div className="flex items-center flex-wrap gap-2 mt-1 text-sm text-gray-600">
                  <MapPin className="w-4 h-4" />
                  <span>
                    {trader.place_label
                      ? trader.landmark_note
                        ? `${trader.place_label} · ${trader.landmark_note}`
                        : trader.place_label
                      : trader.distance_km
                        ? `${trader.distance_km} km away`
                        : trader.zone || 'Kerala'}
                  </span>
                  {trader.approximate && (
                    <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold uppercase tracking-wide border border-primary/30">
                      City area
                    </span>
                  )}
                  <span className="w-1 h-1 rounded-full bg-gray-300" />
                  {trader.bid_active ? (
                    <span className="flex items-center gap-1 text-green-600 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                      Buying Now
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-gray-500 font-semibold">
                      <span className="w-2 h-2 rounded-full bg-gray-400" />
                      Not buying now
                    </span>
                  )}
                  {/* Honest rating surface: the platform has no per-trader
                      rating yet, so the header says so instead of inventing
                      numbers (fixed "4.8 (124)" lived here before). */}
                  <span
                    className="px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500 text-[10px] font-bold uppercase tracking-wide border border-gray-200"
                    title="No ratings yet"
                  >
                    New
                  </span>
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-gray-100 transition-colors"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-gray-500" />
            </button>
          </div>

          {/* Real fields only — the invented Rating/Response/Trades tiles were
              removed; these two come from the live record. */}
          <div className="mt-5 grid grid-cols-2 gap-3">
            <StatCard icon={<MapPin className="w-4 h-4" />} label="Distance" value={trader.distance_km != null ? (trader.distance_km < 1 ? '< 1 km' : `${Math.round(trader.distance_km)} km`) : '—'} />
            <StatCard icon={<MapPinned className="w-4 h-4" />} label="Zone" value={trader.zone || 'Local'} />
          </div>

          <div className="mt-5 bg-gray-50 rounded-xl p-4 border border-gray-200">
            <div className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {trader.bid_active ? 'Active Bid' : 'Bids'}
            </div>
            {trader.bid_active ? (
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-gray-900">{trader.commodity || 'Spices'}</div>
                  <div className="text-sm text-gray-600">
                    {trader.active_until
                      ? `Live bid · active until ${new Date(trader.active_until).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`
                      : 'Live bid'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-black text-primary">₹{Math.round(trader.bid_price_per_kg || 0)}</div>
                  <div className="text-xs font-semibold text-gray-500">per kg</div>
                </div>
              </div>
            ) : (
              <div>
                <div className="text-lg font-bold text-gray-900">No active bid right now</div>
                <div className="text-sm text-gray-600">
                  This trader has shared a buying location but has no live price posted.
                </div>
              </div>
            )}
          </div>

          {/* One destination, one button: both CTAs pushed the same
              trader profile route. */}
          <div className="mt-5">
            <button
              onClick={() => router.push(profileHref)}
              className="w-full flex items-center justify-center gap-2 bg-primary text-primary-foreground px-6 py-3 rounded-xl font-bold hover:bg-brand-700 transition-colors"
            >
              {trader.bid_active && <Phone className="w-4 h-4" />}
              {trader.bid_active ? "Contact Trader" : "View Profile"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function TraderMapView() {
  const geo = useGeolocation();
  const [mapNode, setMapNode] = useState<HTMLDivElement | null>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersLayer = useRef<L.LayerGroup | null>(null);
  const lastFetchedCenter = useRef<[number, number]>(DEFAULT_CENTER);
  
  // Refs to prevent stale closures in Leaflet event listeners
  const filteredTradersRef = useRef<Trader[]>([]);
  const selectedTraderRef = useRef<Trader | null>(null);
  // Monotonic request id: the default-centre fetch and the geolocation-centred
  // one can be in flight together; only the newest may publish results.
  const fetchSeq = useRef(0);
  
  const [traders, setTraders] = useState<Trader[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  // Set once the user closes the "no traders here" hint; it stays hidden over
  // further empty searches and only returns after a populated view happens.
  const [emptyHintHidden, setEmptyHintHidden] = useState(false);
  const [selectedTrader, setSelectedTrader] = useState<Trader | null>(null);
  const [showSearchArea, setShowSearchArea] = useState(false);
  const [activeFilter, setActiveFilter] = useState('All');

  // Trader self-service location (typed city + landmark note, server
  // resolved): the bar above the map shows the saved area and opens the
  // setter. Loaded once per mount; refetch after save so their own marker
  // appears immediately.
  const { user: authUser } = useAuth();
  const isTrader = authUser?.role === "trader";
  const [locBarOpen, setLocBarOpen] = useState(false);
  const [myLocation, setMyLocation] = useState<TraderLocationState | null>(null);
  const profileFetched = useRef(false);

  useEffect(() => {
    if (!isTrader || profileFetched.current) return;
    profileFetched.current = true;
    api
      .get<{ location: TraderLocationState | null }>("/traders/profile")
      .then((d) => setMyLocation(d.location ?? null))
      .catch(() => setMyLocation(null));
  }, [isTrader]);

  // ── Search centre (the orange dot) ────────────────────────────────────────
  // On load it sits where the browser put the user, and it is DRAGGABLE: the
  // dot is a "search from here" handle, so wherever it is dropped becomes the
  // centre of the next result set. userMovedRef makes sure later automatic
  // fixes never yank it back after a deliberate drag.
  const [userCenter, setUserCenter] = useState<[number, number]>(() => parseCenter(geo.lat, geo.lng));
  const userCenterRef = useRef<[number, number]>(userCenter);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userMovedRef = useRef(false);

  // Latest centre for the one-time map init (declared below this effect, so it
  // runs first whenever both fire on the same commit).
  useEffect(() => { userCenterRef.current = userCenter; }, [userCenter]);

  // Keep the dot glued to the centre whenever it moves without a drag
  // (Locate me re-fix). No-op after a dragend — marker is already there.
  useEffect(() => {
    userMarkerRef.current?.setLatLng(userCenter);
  }, [userCenter]);

  // First automatic fix from the browser (fires only when the position
  // actually changes after mount): follow it. Deliberate drags are never
  // overridden; re-fixing after a drag is Locate me's explicit job.
  const geoHydratedRef = useRef(false);
  useEffect(() => {
    if (!geoHydratedRef.current) {
      geoHydratedRef.current = true;
      return;
    }
    if (userMovedRef.current) return;
    const next = parseCenter(geo.lat, geo.lng);
    if (userCenterRef.current[0] === next[0] && userCenterRef.current[1] === next[1]) return;
    // Applied on the next tick: the effect body itself must not set state
    // synchronously (react-hooks/set-state-in-effect).
    const t = window.setTimeout(() => {
      setUserCenter(next);
      mapInstance.current?.setView(next, ZOOM);
    }, 0);
    return () => window.clearTimeout(t);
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

  // The sheet must not freeze a snapshot: a follow-up fetch (geolocation
  // resolving after the default-centre fetch, drag, Locate me) can change the
  // same trader's distance/bid while the sheet is open. Use the live row when
  // it is still in the result set, otherwise keep the last-known one.
  const sheetTrader = selectedTrader
    ? traders.find((t) => t.id === selectedTrader.id) ?? selectedTrader
    : null;

  const redrawMarkers = useCallback(() => {
    if (!mapInstance.current || !markersLayer.current) return;
    const map = mapInstance.current;
    markersLayer.current.clearLayers();

    const currentTraders = filteredTradersRef.current;
    // Dynamic grid size based on zoom for intelligent clustering
    const gridSize = map.getZoom() > 13 ? 60 : 80;
    const clusters = new Map<string, { traders: Trader[]; sumLat: number; sumLng: number }>();

    currentTraders.forEach(tr => {
      // `== null`, not falsy: latitude 0 is a valid coordinate.
      if (tr.latitude == null || tr.longitude == null) return;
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
        if (tr.approximate) {
          // City-level entry: draw the "this is an area, not a pin" halo.
          L.circle(latlng, {
            radius: 4000,
            color: 'var(--primary, #16a34a)',
            weight: 1,
            fillColor: 'var(--primary, #16a34a)',
            fillOpacity: 0.06,
          }).addTo(markersLayer.current!);
        }
      }
    });
  }, []);

  // Trigger redraw when state changes
  useEffect(() => {
    redrawMarkers();
  }, [filteredTraders, selectedTrader, redrawMarkers]);

  const fetchTraders = useCallback(async (lat: number, lng: number) => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    setOffline(false);
    try {
      const params = new URLSearchParams({ lat: lat.toString(), lng: lng.toString(), radius: String(NEARBY_TRADER_RADIUS_KM) });
      const data = await api.get<Trader[]>(`/traders/nearby?${params.toString()}`);
      // A newer centre superseded this request while it was in flight.
      if (seq !== fetchSeq.current) return;
      setTraders(Array.isArray(data) ? data : []);
      // A populated view re-arms the empty-area hint: if a later area comes
      // back empty, the explanation returns instead of a silent blank map.
      if (Array.isArray(data) && data.length > 0) setEmptyHintHidden(false);
    } catch (err) {
      if (seq !== fetchSeq.current) return;
      if (isOfflineError(err)) {
        setOffline(true);
        setTraders([]);
      } else {
        console.error("Failed to fetch traders", err);
      }
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  }, []);

  // Fetch traders independently — decoupled from map init so loading can
  // clear. The request starts on the next tick: the effect body must not flip
  // loading state synchronously (react-hooks/set-state-in-effect), and this
  // also collapses rapid centre changes into one request each.
  useEffect(() => {
    const t = window.setTimeout(() => {
      fetchTraders(userCenter[0], userCenter[1]);
    }, 0);
    return () => window.clearTimeout(t);
  }, [userCenter, fetchTraders]);

  // Initialize map — once per live container. Centre changes (drag, re-locate,
  // geolocation fix) are applied to the existing map and marker, never by
  // recreating the map; teardown only happens when the container itself
  // unmounts (the loading skeleton removes it).
  useEffect(() => {
    if (!mapNode || mapInstance.current) return;

    const map = L.map(mapNode, {
      center: userCenterRef.current,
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
    lastFetchedCenter.current = userCenterRef.current;

    // Draw whatever the nearby fetch already returned. The fetch and the map
    // initialization race: with a fast location fix (or Playwright/geolocation)
    // the results can land BEFORE this layer exists, and the redraw effect only
    // fires on data/selection changes — not on map creation. Without this call
    // the count says "1 trader nearby" while the map stays blank.
    redrawMarkers();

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

    // ── The orange dot: a draggable "search from here" handle ──────────────
    // Wider 34px hit target so it is easy to grab on touch screens.
    const userIcon = L.divIcon({
      className: '',
      html: `<div style="width:34px;height:34px;display:flex;align-items:center;justify-content:center;cursor:grab;"><div style="width:22px;height:22px;border-radius:50%;background:var(--turmeric, #eab308);border:4px solid #fff;box-shadow:0 0 0 2px var(--turmeric, #eab308), 0 4px 12px rgba(0,0,0,.3);animation: spicikles-pulse 2s infinite;"></div></div>`,
      iconSize: [34, 34],
      iconAnchor: [17, 17],
    });
    const userDot = L.marker(userCenterRef.current, { icon: userIcon, draggable: true })
      .addTo(map)
      .bindTooltip("Drag to search another area", {
        direction: "top",
        offset: [0, -22],
        opacity: 0.9,
      });
    userMarkerRef.current = userDot;

    userDot.on('dragstart', () => {
      userMovedRef.current = true;
    });
    userDot.on('dragend', () => {
      const p = userDot.getLatLng();
      setShowSearchArea(false);
      setSelectedTrader(null);
      lastFetchedCenter.current = [p.lat, p.lng];
      map.panTo([p.lat, p.lng], { animate: true });
      // Marker-sync and refetch effects take over from here: results for the
      // dropped region load automatically, no button press needed.
      setUserCenter([p.lat, p.lng]);
    });

    return () => {
      map.remove();
      mapInstance.current = null;
      userMarkerRef.current = null;
    };
  }, [mapNode, redrawMarkers]);

  const handleSearchArea = () => {
    if (!mapInstance.current) return;
    const center = mapInstance.current.getCenter();
    lastFetchedCenter.current = [center.lat, center.lng];
    fetchTraders(center.lat, center.lng);
    setShowSearchArea(false);
  };

  const handleLocateMe = async () => {
    if (!mapInstance.current) return;
    // Ask the device again — a session-cached fix can be stale or wrong (the
    // reason a dot can sit in the wrong state). No fix: fall back to wherever
    // the dot currently is.
    const fresh = await geo.refresh();
    if (fresh) {
      const next = parseCenter(fresh.lat, fresh.lng);
      userMovedRef.current = false;
      lastFetchedCenter.current = next;
      setUserCenter(next); // marker-sync + refetch effects take over
      mapInstance.current.flyTo(next, ZOOM, { duration: 1.2 });
    } else {
      mapInstance.current.flyTo(userCenter, ZOOM, { duration: 1.2 });
    }
    setShowSearchArea(false);
  };

  if (loading && traders.length === 0) {
    return (
      <Card className="h-[70vh] md:h-[80vh] flex items-center justify-center">
        <CardContent className="text-center text-muted-foreground space-y-4">
          <Skeleton className="w-12 h-12 rounded-full mx-auto" />
          <Skeleton className="h-4 w-3/5 mx-auto" />
        </CardContent>
      </Card>
    );
  }

  if (offline && traders.length === 0) {
    return (
      <Card className="h-[70vh] md:h-[80vh] flex items-center justify-center">
        <CardContent className="text-center text-muted-foreground space-y-4 px-6">
          <div className="w-16 h-16 rounded-full bg-muted flex items-center justify-center mx-auto">
            <MapPin className="w-8 h-8 text-muted-foreground/50" />
          </div>
          <h3 className="text-lg font-bold text-foreground">Unable to connect</h3>
          <p className="text-sm max-w-xs">The market server is temporarily unavailable. Please try again in a moment.</p>
          <button
            onClick={() => fetchTraders(userCenter[0], userCenter[1])}
            className="px-5 py-2.5 bg-primary text-primary-foreground rounded-xl font-bold text-sm hover:bg-brand-700 transition-colors"
          >
            Retry
          </button>
        </CardContent>
      </Card>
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
        /* .scrollbar-hide comes from the global utility (globals.css) — the local
           copy here used to shadow it. */
      `}</style>

      {isTrader && (
        <div className="mb-4">
          <div className="bg-card rounded-2xl border border-border px-4 py-3 shadow-lg flex flex-wrap items-center gap-3">
            <MapPinned className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground">
                {myLocation?.has_location
                  ? `Your store shows as: ${myLocation.city ?? "saved area"}${myLocation.state ? `, ${myLocation.state}` : ""}`
                  : "Your store has no map location yet"}
              </p>
              {myLocation?.has_location && myLocation.landmark_note && (
                <p className="text-xs text-muted-foreground truncate">{myLocation.landmark_note}</p>
              )}
            </div>
            <button
              onClick={() => setLocBarOpen((v) => !v)}
              aria-expanded={locBarOpen}
              className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-brand-700 transition-colors flex items-center gap-2"
            >
              <MapPinned className="w-4 h-4" aria-hidden="true" />
              {myLocation?.has_location ? "Update location" : "Set location by city"}
            </button>
          </div>
          {locBarOpen && (
            <div className="mt-3">
              <CityLocationInput
                location={myLocation}
                onSaved={(loc) => {
                  setMyLocation(loc);
                  setLocBarOpen(false);
                  if (mapInstance.current) {
                    const c = mapInstance.current.getCenter();
                    fetchTraders(c.lat, c.lng);
                  }
                }}
                onRemoved={() => {
                  setMyLocation(EMPTY_LOCATION);
                  setLocBarOpen(false);
                  if (mapInstance.current) {
                    const c = mapInstance.current.getCenter();
                    fetchTraders(c.lat, c.lng);
                  }
                }}
              />
            </div>
          )}
        </div>
      )}

      <div className="bg-card rounded-2xl overflow-hidden border border-border shadow-lg">
        <div className="h-[70vh] md:h-[80vh] relative">
          <div ref={setMapNode} className="h-full w-full" />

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
                  className="px-6 py-3 bg-primary text-primary-foreground rounded-full font-bold hover:bg-brand-700 transition-colors flex items-center gap-2"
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
                <Users className="w-3 h-3" /> {filteredTraders.length} {filteredTraders.length === 1 ? 'trader' : 'traders'} nearby
              </span>
            </div>
          )}

          {traders.length === 0 && !loading && !offline && !emptyHintHidden && (
            <div className="absolute inset-0 z-[1000] flex items-center justify-center pointer-events-none pb-14">
              <div className="relative px-7 py-4 bg-white/95 backdrop-blur-sm border border-gray-200 rounded-2xl shadow-lg text-center max-w-xs">
                <button
                  onClick={() => setEmptyHintHidden(true)}
                  className="absolute top-1 right-1 p-1.5 rounded-full hover:bg-gray-100 transition-colors pointer-events-auto"
                  aria-label="Dismiss this message"
                >
                  <X className="w-3.5 h-3.5 text-gray-500" />
                </button>
                <p className="text-sm font-bold text-gray-900">No verified traders within {NEARBY_TRADER_RADIUS_KM} km</p>
                <p className="text-xs text-gray-600 mt-1">
                  Drag the orange dot to another spot — results for that region load automatically.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>

      {sheetTrader && createPortal(
        <TraderBottomSheet trader={sheetTrader} onClose={() => setSelectedTrader(null)} />,
        document.body
      )}
    </>
  );
}
