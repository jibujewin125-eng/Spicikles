"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useLocale } from "next-intl";
import { Search, MapPin, Heart, SlidersHorizontal, Star } from "lucide-react";
import { sanitize, sanitizeUrl } from "@/lib/sanitize";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";

const categories = ["All Spices", "Black Pepper", "Cardamom", "Turmeric", "Nutmeg"];

export default function MarketplacePage() {
  const locale = useLocale();
  const [activeCategory, setActiveCategory] = useState("All Spices");
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  // TODO: Wired to /api/marketplace/listings (already exists in backend)
  const [spices, setSpices] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/marketplace/listings", { credentials: "include" })
      .then(r => r.json())
      .then(data => { if (Array.isArray(data)) setSpices(data); })
      .catch((err) => console.error("[MarketplacePage] Failed to load listings:", err))
      .finally(() => setLoading(false));
  }, []);

  const toggleWishlist = (id: string) => {
    setWishlist((prev) => prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]);
  };

  const filtered = spices.filter(
    (s) =>
      (activeCategory === "All Spices" || s.name === activeCategory || s.category === activeCategory) &&
      (search === "" || s.name.toLowerCase().includes(search.toLowerCase()) || s.location.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Marketplace</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight">Marketplace</h1>
          <p className="text-muted-foreground mt-1 text-sm">Discover fresh spices from verified farmers</p>
        </div>
        <button className="w-10 h-10 rounded-xl bg-muted/30 border border-border flex items-center justify-center text-muted-foreground hover:text-primary transition-all" aria-label="Filter">
          <SlidersHorizontal className="w-4 h-4" />
        </button>
      </div>

      <div className="relative mb-5">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none w-4 h-4" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search spices, grade, location..."
          className="w-full pl-11 pr-4 py-3 rounded-xl bg-muted/30 border border-border text-foreground placeholder:text-muted-foreground text-sm focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
        />
      </div>

      <div className="flex gap-2 overflow-x-auto scrollbar-hide mb-8 pb-1">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
              activeCategory === cat
                ? "bg-primary text-primary-foreground shadow-lg shadow-primary/30"
                : "bg-muted/30 border border-border text-muted-foreground hover:border-primary hover:text-primary"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {filtered.map((spice) => (
          <Link
            key={spice.id}
            href={`/${locale}/product/${spice.id}`}
            className="group bg-card rounded-xl border border-border overflow-hidden hover:shadow-xl hover:border-primary/30 transition-all duration-300"
          >
            <div className={`relative aspect-[4/3] bg-gradient-to-br from-amber-900/30 to-stone-900/50 flex items-center justify-center overflow-hidden`}>
              <ImageWithFallback
                src={sanitizeUrl(spice.image)}
                alt={sanitize(spice.name)}
                className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
              <div className="absolute top-3 left-3 flex gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-card/90 text-xs font-bold text-foreground">{sanitize(spice.grade)}</span>
                {spice.verified && (
                  <span className="px-2.5 py-0.5 rounded-full bg-primary/90 backdrop-blur-sm text-xs font-bold text-primary-foreground flex items-center gap-1">
                    <Star className="w-3 h-3 fill-current" /> Verified
                  </span>
                )}
              </div>
              <button
                onClick={(e) => { e.preventDefault(); toggleWishlist(spice.id); }}
                className="absolute top-3 right-3 w-9 h-9 rounded-full bg-muted/30 flex items-center justify-center hover:bg-muted/50 transition-all"
                aria-label="Toggle wishlist"
              >
                <Heart className={`w-4 h-4 transition-colors ${wishlist.includes(spice.id) ? "fill-destructive text-destructive" : "text-foreground"}`} />
              </button>
            </div>
            <div className="p-4">
              <div className="flex items-center justify-between mb-1">
                <h3 className="font-bold text-foreground">{sanitize(spice.name)}</h3>
                <span className={`text-sm font-bold ${spice.up ? "text-success" : "text-destructive"}`}>{sanitize(spice.change)}</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground mb-3">
                <span>{sanitize(spice.quantity)}</span>
                <span className="w-1 h-1 rounded-full bg-border" />
                <span className="text-primary font-bold">{spice.offers} offers</span>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-xl font-black text-foreground">{sanitize(spice.price)}</span>
                  <span className="text-xs text-muted-foreground"> / kg</span>
                </div>
                <div className="flex items-center gap-1 text-xs text-muted-foreground">
                  <MapPin className="w-3 h-3" /> {sanitize(spice.distance)}
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {[1,2,3,4].map(i => (
            <div key={i} className="bg-card rounded-xl border border-border overflow-hidden">
              <div className="aspect-[4/3] bg-muted/30 animate-pulse" />
              <div className="p-4 space-y-2">
                <div className="h-4 bg-muted/30 rounded w-3/4 animate-pulse" />
                <div className="h-3 bg-muted/30 rounded w-1/2 animate-pulse" />
                <div className="h-5 bg-muted/30 rounded w-1/3 animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : filtered.length === 0 && (
        <div className="text-center py-24">
          <div className="w-16 h-16 rounded-2xl bg-muted/30 flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-bold text-foreground mb-1">No spices found</h3>
          <p className="text-sm text-muted-foreground">Try a different search or category</p>
        </div>
      )}
    </div>
  );
}
