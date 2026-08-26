import { FarmerPoint, MapFilters } from "@/types/map";
import { api } from "@/lib/api";

interface MapFarmersResponse {
  data: {
    id: string;
    name: string;
    profile_image: string | null;
    is_verified: boolean;
    is_premium: boolean;
    is_organic: boolean;
    is_export_ready: boolean;
    rating: number | null;
    latitude: number;
    longitude: number;
    village: string | null;
    district: string | null;
    inventory: { spice: string; quantity: number; price: number }[];
  }[];
}

export async function fetchMapFarmers(params: {
  minLat: number;
  minLng: number;
  maxLat: number;
  maxLng: number;
  query?: string;
  spices?: string[];
  minRating?: number;
  organic?: boolean;
  exportReady?: boolean;
}): Promise<FarmerPoint[]> {
  const searchParams = new URLSearchParams();
  searchParams.set("minLat", String(params.minLat));
  searchParams.set("minLng", String(params.minLng));
  searchParams.set("maxLat", String(params.maxLat));
  searchParams.set("maxLng", String(params.maxLng));
  if (params.query) searchParams.set("query", params.query);
  if (params.spices && params.spices.length > 0) searchParams.set("spices", params.spices.join(","));
  if (params.minRating) searchParams.set("minRating", String(params.minRating));
  if (params.organic) searchParams.set("organic", "true");
  if (params.exportReady) searchParams.set("export_ready", "true");

  const result = await api.get<MapFarmersResponse>(`/traders/map/farmers?${searchParams.toString()}`);

  return result.data.map((farmer) => ({
    type: "Feature" as const,
    id: farmer.id,
    properties: {
      id: farmer.id,
      name: farmer.name,
      profileImage: farmer.profile_image,
      isVerified: farmer.is_verified,
      isPremium: farmer.is_premium,
      isOrganic: farmer.is_organic,
      isExportReady: farmer.is_export_ready,
      rating: farmer.rating,
      village: farmer.village,
      district: farmer.district,
      inventory: farmer.inventory,
      cluster: false,
    },
    geometry: {
      type: "Point" as const,
      coordinates: [farmer.longitude, farmer.latitude] as [number, number],
    },
  }));
}
