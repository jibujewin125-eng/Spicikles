import { useState, useEffect, useRef, useCallback } from "react";
import { fetchMapFarmers } from "@/services/mapService";
import { MapBounds, MapFilters } from "@/types/map";
import { useDebounce } from "@/hooks/useDebounce";

export function useMapData(bounds: MapBounds | null, zoom: number, filters: MapFilters) {
  const [clusters, setClusters] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const workerRef = useRef<Worker | null>(null);

  const debouncedFilters = useDebounce(filters, 300);

  useEffect(() => {
    if (typeof window !== "undefined" && !workerRef.current) {
      workerRef.current = new Worker(
        new URL("../workers/clustering.worker.ts", import.meta.url)
      );

      workerRef.current.onmessage = (event) => {
        if (event.data.type === "CLUSTERS") {
          setClusters(event.data.payload);
          setIsLoading(false);
        }
      };
    }

    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const fetchData = useCallback(async () => {
    if (!bounds) return;

    setIsLoading(true);
    try {
      const points = await fetchMapFarmers({
        minLat: bounds.south,
        minLng: bounds.west,
        maxLat: bounds.north,
        maxLng: bounds.east,
        query: debouncedFilters.query || undefined,
        spices: debouncedFilters.spices.length > 0 ? debouncedFilters.spices : undefined,
        organic: debouncedFilters.organic || undefined,
        exportReady: debouncedFilters.exportReady || undefined,
        minRating: debouncedFilters.minRating || undefined,
      });

      workerRef.current?.postMessage({ type: "LOAD", payload: { points } });
      workerRef.current?.postMessage({ type: "GET_CLUSTERS", payload: { bounds, zoom } });
    } catch (error) {
      console.error("Error fetching map data:", error);
      setIsLoading(false);
    }
  }, [bounds, zoom, debouncedFilters]);

  // The fetch is started from the effect's own async body rather than
  // straight from the effect body: a state update made synchronously by
  // an effect forces React into a second render pass before the browser
  // paints.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await Promise.resolve()
      if (cancelled) return
      await fetchData()
    })()
    return () => { cancelled = true }
  }, [fetchData])

  useEffect(() => {
    if (bounds) {
      workerRef.current?.postMessage({ type: "GET_CLUSTERS", payload: { bounds, zoom } });
    }
  }, [bounds, zoom]);

  return { clusters, isLoading, refetch: fetchData };
}
