export interface MapBounds {
  west: number;
  south: number;
  east: number;
  north: number;
}

export interface FarmerPoint {
  type: "Feature";
  id: string;
  properties: {
    id: string;
    name: string;
    profileImage?: string | null;
    isVerified: boolean;
    isPremium: boolean;
    isOrganic: boolean;
    isExportReady: boolean;
    rating: number | null;
    village?: string | null;
    district?: string | null;
    inventory?: { spice: string; quantity: number; price: number }[];
    cluster: boolean;
  };
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
}

export interface MapFilters {
  query: string;
  spices: string[];
  minRating: number;
  organic: boolean;
  exportReady: boolean;
}
