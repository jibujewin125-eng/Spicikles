"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import { toast } from "sonner";
import { ArrowLeft, Heart, Share2, Star, MapPin, Truck, MessageCircle, BadgeCheck, Send } from "lucide-react";
import { sanitize, sanitizeUrl } from "@/lib/sanitize";
import { ImageWithFallback } from "@/components/figma/ImageWithFallback";
import { checkBidConversation } from "@/lib/chat";

export default function ProductDetailPage() {
  const params = useParams();
  const router = useRouter();
  const locale = useLocale();
  const id = params?.id as string || "";
  const [product, setProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [wishlisted, setWishlisted] = useState(false);
  const [existingExpressionId, setExistingExpressionId] = useState<string | null>(null);
  const [expressing, setExpressing] = useState(false);

  useEffect(() => {
    fetch(`/api/marketplace/product/${id}`, { credentials: "include" })
      .then(r => r.json())
      .then(d => { if (d) setProduct(d); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!id) return;
    checkBidConversation(id).then((res) => {
      setExistingExpressionId(res.expression_id);
    }).catch(() => {});
  }, [id]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
        <div className="h-5 w-48 bg-muted/30 rounded animate-pulse mb-6" />
        <div className="grid lg:grid-cols-2 gap-8">
          <div className="aspect-[4/3] rounded-2xl bg-muted/30 animate-pulse" />
          <div className="space-y-6">
            <div className="h-8 w-3/4 bg-muted/30 rounded animate-pulse" />
            <div className="h-4 w-1/4 bg-muted/30 rounded animate-pulse" />
            <div className="h-4 w-full bg-muted/30 rounded animate-pulse" />
            <div className="h-4 w-2/3 bg-muted/30 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Link href={`/${locale}/marketplace`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors mb-6">
          <ArrowLeft className="w-4 h-4" /> Back to Marketplace
        </Link>
        <div className="text-center py-24">
          <h1 className="text-2xl font-bold text-foreground mb-2">Product not found</h1>
          <p className="text-muted-foreground">This listing may have expired or been removed.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="flex items-center justify-between mb-6">
        <Link href={`/${locale}/marketplace`} className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors">
          <ArrowLeft className="w-4 h-4" /> Back to Marketplace
        </Link>
        <div className="flex gap-2">
          <button className="w-9 h-9 rounded-full bg-muted/30 border border-border flex items-center justify-center text-muted-foreground hover:text-primary transition-all" aria-label="Share">
            <Share2 className="w-4 h-4" />
          </button>
          <button onClick={() => setWishlisted(!wishlisted)} className="w-9 h-9 rounded-full bg-muted/30 border border-border flex items-center justify-center text-muted-foreground hover:text-destructive transition-all" aria-label="Save">
            <Heart className={`w-4 h-4 ${wishlisted ? "fill-destructive text-destructive" : ""}`} />
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-8">
        <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-gradient-to-br from-amber-900/30 to-stone-900/50 shadow-lg">
          <ImageWithFallback src={sanitizeUrl(product.images?.[0])} alt={sanitize(product.name)} className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
          <div className="absolute top-4 left-4 flex gap-2">
            <span className="px-3 py-1 rounded-full bg-muted/30 text-xs font-bold text-foreground">{sanitize(product.category)}</span>
            {product.verified && (
              <span className="px-3 py-1 rounded-full bg-primary/90 backdrop-blur-sm text-xs font-bold text-primary-foreground flex items-center gap-1">
                <BadgeCheck className="w-3 h-3" /> Verified
              </span>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-1">{sanitize(product.name)}</h1>
            <span className="text-primary font-bold">{sanitize(product.grade)}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star key={star} className={`w-4 h-4 ${star <= Math.floor(product.seller?.rating ?? 0) ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`} />
              ))}
            </div>
            <span className="text-sm font-bold text-foreground">{product.seller?.rating ?? 0}</span>
            <span className="text-sm text-muted-foreground">({product.seller?.reviews ?? 0} reviews)</span>
          </div>

          <div className="flex items-center gap-3 bg-card rounded-xl p-4 border border-border">
            <div className="w-12 h-12 rounded-full bg-primary/20 flex items-center justify-center text-primary font-black text-lg">
              {sanitize(product.seller?.name)?.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)}
            </div>
            <div>
              <div className="font-bold text-foreground">{sanitize(product.seller?.name)}</div>
              <div className="text-sm text-muted-foreground flex items-center gap-1">
                <BadgeCheck className="w-3.5 h-3.5 text-primary" /> {product.seller?.role ?? "Seller"}
              </div>
            </div>
          </div>

          <div className="flex items-baseline justify-between">
            <div>
              <span className="text-4xl font-black text-foreground">₹{product.price}</span>
              <span className="text-muted-foreground text-lg ml-1">/ kg</span>
              <p className="text-sm text-muted-foreground mt-1">Market Rate ₹{product.marketRate} / kg</p>
            </div>
            <span className={`text-lg font-bold ${product.up ? "text-success" : "text-destructive"}`}>{product.change}</span>
          </div>

          <div>
            <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-2">Description</h3>
            <p className="text-foreground/80 leading-relaxed">{sanitize(product.description)}</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Quantity", value: sanitize(product.quantity) },
              { label: "Location", value: sanitize(product.location)?.split(",")[0] },
              { label: "Moisture", value: sanitize(product.moisture) },
              { label: "Quality", value: sanitize(product.quality) },
            ].map((d, i) => (
              <div key={i} className="bg-card rounded-xl p-4 border border-border">
                <div className="text-xs text-muted-foreground uppercase tracking-wider mb-1 font-bold">{d.label}</div>
                <div className="text-sm font-bold text-foreground">{d.value}</div>
              </div>
            ))}
          </div>

          <div className="bg-card rounded-xl p-4 border border-border">
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-foreground">Location</h4>
                <p className="text-sm text-muted-foreground">{sanitize(product.location)}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 mt-3">
              <Truck className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
              <div>
                <h4 className="font-bold text-foreground">Delivery Information</h4>
                <p className="text-sm text-muted-foreground">{sanitize(product.delivery)}</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={async () => {
                if (expressing) return;
                setExpressing(true);
                try {
                  const res = await fetch("/api/traders/bids/express", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "include",
                    body: JSON.stringify({ trader_bid_id: id, yield_qty_kg: 1 }),
                  });
                  if (res.ok) {
                    const data = await res.json();
                    setExistingExpressionId(data.expression_id);
                    toast.success("Interest expressed! Opening conversation...");
                    router.push(`/${locale}/messages/inbox/${data.expression_id}`);
                  } else {
                    const err = await res.json().catch(() => ({}));
                    toast.error(err.detail?.detail || err.detail || "Failed to express interest");
                  }
                } catch {
                  toast.error("Network error");
                }
                setExpressing(false);
              }}
              disabled={expressing}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-primary text-primary-foreground font-bold rounded-xl hover:shadow-xl hover:shadow-primary/30 transition-all disabled:opacity-60"
            >
              <Send className="w-4 h-4" /> {expressing ? "Expressing..." : "Express Interest"}
            </button>
            <button
              onClick={() => {
                if (existingExpressionId) {
                  router.push(`/${locale}/messages/inbox/${existingExpressionId}`);
                } else {
                  toast.info("Express interest first to message the seller");
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-muted/30 border border-border text-foreground font-bold rounded-xl hover:border-primary hover:text-primary transition-all"
            >
              <MessageCircle className="w-4 h-4" /> Message Seller
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
