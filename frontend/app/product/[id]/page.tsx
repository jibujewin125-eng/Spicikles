'use client';
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, MapPin, Truck, Heart, Share2, Star } from "lucide-react";
import { sanitize, sanitizeUrl } from "@/lib/sanitize";

export default function ProductDetail() {
  const { id } = useParams();
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // TODO: Fetches from /api/marketplace/product/[id]
  useEffect(() => {
    fetch(`/api/marketplace/product/${id}`)
      .then(r => r.json())
      .then(d => { if (d) setProduct(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <div className="h-6 w-48 bg-muted/30 animate-pulse rounded mb-6" />
        <div className="rounded-3xl border border-border overflow-hidden">
          <div className="grid md:grid-cols-2 gap-0">
            <div className="aspect-square bg-muted/30 animate-pulse" />
            <div className="p-8 md:p-12 space-y-4">
              <div className="h-4 w-24 bg-muted/30 rounded animate-pulse" />
              <div className="h-8 w-3/4 bg-muted/30 rounded animate-pulse" />
              <div className="h-4 w-1/2 bg-muted/30 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link href="/" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Link>
        <div className="text-center py-24">
          <h1 className="text-2xl font-bold text-foreground mb-2">Product not found</h1>
          <p className="text-muted-foreground">This listing may have expired or been removed.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link href="/" className="inline-flex items-center text-sm font-medium text-muted-foreground hover:text-foreground mb-6">
        <ArrowLeft className="w-4 h-4 mr-1" /> Back
      </Link>

      <div className="rounded-3xl border border-border overflow-hidden shadow-sm bg-card">
        <div className="grid md:grid-cols-2 gap-0">
          <div className="relative aspect-square md:aspect-auto md:h-full bg-muted">
            <img src={sanitizeUrl(product.img || product.images?.[0] || "")} alt={sanitize(product.name)} className="w-full h-full object-cover" />
            <div className="absolute top-4 right-4 space-y-2">
              <button className="w-10 h-10 rounded-full flex items-center justify-center shadow-md bg-background/80 backdrop-blur-sm text-muted-foreground hover:text-destructive transition-colors">
                <Heart className="w-5 h-5" />
              </button>
              <button className="w-10 h-10 rounded-full flex items-center justify-center shadow-md bg-background/80 backdrop-blur-sm text-muted-foreground hover:text-primary transition-colors">
                <Share2 className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-8 md:p-12 flex flex-col justify-center">
            <div className="mb-2 flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-primary-foreground bg-primary px-2.5 py-1 rounded-md">{sanitize(product.category) || "Spice"}</span>
              {product.verified && (
                <span className="flex items-center text-xs font-bold uppercase tracking-wider bg-success/10 text-success px-2.5 py-1 rounded-md">
                  <ShieldCheck className="w-3 h-3 mr-1" /> Verified
                </span>
              )}
            </div>

            <h1 className="text-3xl md:text-4xl font-extrabold text-foreground mb-4">{sanitize(product.name)}</h1>

            <div className="flex items-center gap-4 mb-6 text-sm">
              <div className="flex items-center text-amber-500">
                <Star className="w-4 h-4 fill-current" />
                <span className="font-bold ml-1 text-foreground">{product.rating || "—"}</span>
                {product.reviews && <span className="text-muted-foreground ml-1">({product.reviews} reviews)</span>}
              </div>
              {product.farmer && (
                <>
                  <div className="w-1 h-1 rounded-full bg-border" />
                  <span className="text-muted-foreground font-medium">Sold by {sanitize(product.farmer)}</span>
                </>
              )}
            </div>

            <div className="flex items-baseline gap-2 mb-8">
              <span className="text-4xl font-black text-foreground">{sanitize(product.price)}</span>
              <span className="text-lg text-muted-foreground">{product.unit || "/kg"}</span>
            </div>

            <p className="text-muted-foreground leading-relaxed mb-8">{sanitize(product.description)}</p>

            {product.specs && (
              <div className="grid grid-cols-2 gap-4 mb-8">
                {product.specs.map((spec: any, i: number) => (
                  <div key={i} className="bg-muted/30 p-3 rounded-xl border border-border">
                    <div className="text-xs text-muted-foreground mb-1">{sanitize(spec.label)}</div>
                    <div className="font-semibold text-foreground">{sanitize(spec.value)}</div>
                  </div>
                ))}
              </div>
            )}

            {(product.location || product.qty) && (
              <div className="flex items-center gap-6 mb-8 p-4 bg-amber-500/5 rounded-xl border border-amber-500/20 text-sm">
                {product.location && (
                  <div className="flex items-center text-amber-600">
                    <MapPin className="w-5 h-5 mr-2 shrink-0" />
                    <div>
                      <div className="font-bold text-foreground">{sanitize(product.location)}</div>
                      {product.dist && <div className="text-muted-foreground text-xs">{sanitize(product.dist)} away</div>}
                    </div>
                  </div>
                )}
                {product.qty && (
                  <>
                    <div className="h-10 w-px bg-amber-500/20" />
                    <div className="flex items-center text-amber-600">
                      <Truck className="w-5 h-5 mr-2 shrink-0" />
                      <div>
                        <div className="font-bold text-foreground">{sanitize(product.qty)}</div>
                        <div className="text-muted-foreground text-xs">Ready for dispatch</div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex gap-4 mt-auto">
              <button className="flex-1 bg-primary hover:bg-primary/90 text-primary-foreground py-4 rounded-xl font-bold shadow-lg shadow-primary/20 transition-all">
                Express Interest
              </button>
              <button className="px-6 py-4 bg-foreground/10 hover:bg-foreground/20 text-foreground rounded-xl font-bold transition-all">
                Message Seller
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
