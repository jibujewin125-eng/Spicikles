"use client";
import { useEffect, useState, useMemo, useRef, useCallback } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Skeleton } from "@/components/ui/skeleton";
import { Users } from "lucide-react";
import { sanitize } from "@/lib/sanitize";
import { useMapData } from "@/hooks/useMapData";
import { MapControls } from "./MapControls";
import { FarmerInfoCard } from "./FarmerInfoCard";
import { MapBounds, MapFilters } from "@/types/map";

const DEFAULT_CENTER: [number, number] = [10.0, 76.5];
const DEFAULT_ZOOM = 8;

function createClusterIcon(count: number): L.DivIcon {
  const size = count < 10 ? 36 : count < 100 ? 44 : 52;
  return L.divIcon({
    className: "",
    html: `<div style="width:${size}px;height:${size}px;border-radius:50%;background:var(--primary);color:white;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${count < 10 ? 13 : count < 100 ? 12 : 11}px;box-shadow:0 2px 8px rgba(0,0,0,.3);border:2px solid white;cursor:pointer;">${count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createFarmerIcon(isVerified: boolean): L.DivIcon {
  const color = isVerified ? "var(--success)" : "var(--cardamom)";
  return L.divIcon({
    className: "",
    html: `<div style="width:28px;height:28px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center;cursor:pointer;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -28],
  });
}

export default function TraderFarmerMapView() {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);

  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [selectedFarmer, setSelectedFarmer] = useState<any>(null);
  const [zoom, setZoom] = useState(DEFAULT_ZOOM);
  const [filters, setFilters] = useState<MapFilters>({
    query: "",
    spices: [],
    minRating: 0,
    organic: false,
    exportReady: false,
  });

  const { clusters, isLoading } = useMapData(bounds, zoom, filters);

  const handleMoveEnd = useCallback((map: L.Map) => {
    const b = map.getBounds();
    setBounds({
      west: b.getWest(),
      south: b.getSouth(),
      east: b.getEast(),
      north: b.getNorth(),
    });
    setZoom(map.getZoom());
  }, []);

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current, {
      center: DEFAULT_CENTER,
      zoom: DEFAULT_ZOOM,
      zoomControl: false,
      attributionControl: false,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    map.on("moveend", () => handleMoveEnd(map));
    map.on("zoomend", () => handleMoveEnd(map));

    mapInstance.current = map;

    return () => {
      map.remove();
      mapInstance.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapInstance.current) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    clusters.forEach((cluster) => {
      const [longitude, latitude] = cluster.geometry.coordinates;
      const { cluster: isCluster, point_count, id, ...properties } = cluster.properties;

      if (isCluster) {
        const marker = L.marker([latitude, longitude], { icon: createClusterIcon(point_count) })
          .addTo(mapInstance.current!)
          .on("click", () => {
            mapInstance.current!.flyTo([latitude, longitude], zoom + 2, { duration: 0.5 });
          });
        markersRef.current.push(marker);
      } else {
        const marker = L.marker([latitude, longitude], {
          icon: createFarmerIcon(properties.isVerified),
        })
          .addTo(mapInstance.current!)
          .bindPopup(
            `<div style="font-size:13px">
              <strong>${sanitize(properties.name)}</strong><br/>
              ${sanitize(properties.village || "Kerala")}, ${sanitize(properties.district || "India")}
            </div>`
          )
          .on("click", () => {
            setSelectedFarmer({
              ...properties,
              coordinates: { longitude, latitude },
            });
          });
        markersRef.current.push(marker);
      }
    });
  }, [clusters, zoom]);

  return (
    <div className="bg-card rounded-2xl overflow-hidden border border-border h-[70vh] relative">
      <div className="absolute top-4 left-4 right-4 z-[1000]">
        <MapControls filters={filters} setFilters={setFilters} />
      </div>

      <div ref={mapRef} className="h-full w-full" />

      {clusters.length > 0 && (
        <div className="absolute top-20 left-4 z-[1000]">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-card/90 backdrop-blur-sm border border-border text-xs font-bold text-foreground shadow-lg">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            <Users className="w-3 h-3" /> {clusters.filter((c) => !c.properties.cluster).length} farmers
          </span>
        </div>
      )}

      {selectedFarmer && (
        <FarmerInfoCard
          farmer={selectedFarmer}
          onClose={() => setSelectedFarmer(null)}
          onViewProfile={() => {}}
        />
      )}

      {isLoading && (
        <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-[1000]">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      )}
    </div>
  );
}
