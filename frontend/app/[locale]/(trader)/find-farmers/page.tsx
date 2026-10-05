"use client";
import { useEffect } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useAuth } from "@/lib/auth";
import dynamic from "next/dynamic";

const TraderFarmerMapView = dynamic(() => import("@/components/map/TraderFarmerMapView"), {
  ssr: false,
  loading: () => (
    <div className="h-[70vh] flex items-center justify-center bg-card rounded-2xl border border-border">
      <div className="text-center text-muted-foreground space-y-4">
        <div className="w-12 h-12 rounded-full bg-muted/30 animate-pulse mx-auto" />
        <div className="h-4 w-3/5 bg-muted/30 animate-pulse rounded mx-auto" />
      </div>
    </div>
  ),
});

export default function FindFarmersPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "trader") {
      router.replace("/");
      return;
    }
  }, [loading, user, router]);

  if (loading || !user || user.role !== "trader") return null;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Farmer Map</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">Find Farmers</h1>
        <p className="text-muted-foreground mt-1 text-sm">Discover verified spice farmers near you</p>
      </div>
      <TraderFarmerMapView />
    </div>
  );
}
