"use client";
import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

const TraderMapView = dynamic(() => import("@/components/map/TraderMapView"), {
  ssr: false,
  loading: () => (
    <Card className="h-[60vh] flex items-center justify-center">
      <CardContent className="text-center text-muted-foreground space-y-4">
        <Skeleton className="w-12 h-12 rounded-full mx-auto" />
        <Skeleton className="h-4 w-3/5 mx-auto" />
      </CardContent>
    </Card>
  ),
});

export default function MapPage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Nearby Traders</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight">Trader Map</h1>
        <p className="text-muted-foreground mt-1 text-sm">Find verified spice traders near you</p>
      </div>
      <TraderMapView />
    </div>
  );
}
