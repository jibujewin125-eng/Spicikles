'use client';
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { MapPin, Navigation, Loader2 } from "lucide-react";

interface StoreLocationCardProps {}

export function StoreLocationCard(_props: StoreLocationCardProps) {
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [geoLoading, setGeoLoading] = useState(false);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation not supported");
      return;
    }
    setGeoLoading(true);
    setError("");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGeoLoading(false);
      },
      () => {
        setError("Could not detect location. Please enter manually.");
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    setSuccess(false);

    try {
      const res = await fetch("/api/traders/location", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: parseFloat(lat), lng: parseFloat(lng) }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail?.detail || data.detail || `Failed (${res.status})`);
      }

      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
    } catch (err: any) {
      setError(err?.message || "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-card rounded-xl border border-border p-5">
      <div className="flex items-center gap-2 mb-4">
        <MapPin className="w-5 h-5 text-primary" />
        <h3 className="font-bold text-foreground">Store Location</h3>
      </div>
      <p className="text-sm text-muted-foreground mb-4">
        Set your store location so farmers can find you on the map.
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        {error && (
          <div className="bg-destructive/10 border border-destructive/30 text-destructive px-3 py-2 rounded-lg text-xs">
            {error}
          </div>
        )}
        {success && (
          <div className="bg-primary/10 border border-primary/30 text-primary px-3 py-2 rounded-lg text-xs">
            Location updated successfully!
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Latitude</label>
            <input
              type="number"
              step="any"
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              required
              min="-90"
              max="90"
              placeholder="e.g. 10.0024"
              className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted-foreground mb-1">Longitude</label>
            <input
              type="number"
              step="any"
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              required
              min="-180"
              max="180"
              placeholder="e.g. 76.3012"
              className="w-full px-3 py-2 bg-muted/30 border border-border rounded-lg text-sm focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={detectLocation}
            disabled={geoLoading}
          >
            {geoLoading ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <Navigation className="w-4 h-4 mr-1" />}
            Detect
          </Button>
          <Button type="submit" className="flex-1" disabled={loading || !lat || !lng}>
            {loading ? "Saving..." : "Save Location"}
          </Button>
        </div>
      </form>
    </div>
  );
}
