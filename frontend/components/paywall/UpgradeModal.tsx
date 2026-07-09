'use client';
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Gem, Check, X, ArrowRight } from "lucide-react";

export default function UpgradeModal({ feature, onClose }: { feature: string | null; onClose: () => void }) {
  const { user } = useAuth();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  if (!feature) return null;

  const handleUpgrade = async (plan: string) => {
    setLoading(true);
    try {
      const token = localStorage.getItem("ispice_token");
      const res = await fetch("/api/payments/subscription/create", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upgrade failed");
      if (data.short_url) {
        window.location.href = data.short_url;
      } else if (data.subscription_id && typeof window !== "undefined" && (window as any).Razorpay) {
        const options = {
          key: data.key_id,
          subscription_id: data.subscription_id,
          amount: data.amount_paise,
          currency: "INR",
          name: "iSpice",
          description: `${plan} Plan`,
          handler: async () => { router.refresh(); onClose(); },
          prefill: { email: user?.email },
          theme: { color: "var(--cardamom)" },
        };
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } else {
        router.refresh();
        onClose();
      }
    } catch (err) {
      if (process.env.NODE_ENV !== "production") console.error(err);
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div
        className="relative max-w-sm w-full animate-in"
        onClick={e => e.stopPropagation()}
      >
        <div className="surface rounded-2xl overflow-hidden shadow-2xl">
          <div className="px-6 pt-8 pb-6 text-center relative">
            <button
              onClick={onClose}
              className="absolute top-4 right-4 w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center hover:bg-white/20 transition-all duration-200 active:scale-90"
              aria-label="Close"
            >
              <X className="w-4 h-4 text-white/60" />
            </button>
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-amber-500/20 to-amber-600/20 flex items-center justify-center mx-auto mb-4">
              <Gem className="w-7 h-7 text-amber-400" />
            </div>
            <h2 className="text-xl font-bold text-white">Out of Tokens</h2>
            <p className="text-sm text-gray-400 mt-1.5">
              Upgrade to unlock <span className="text-amber-400 font-medium">{feature}</span>
            </p>
          </div>

          <div className="px-6 py-5 space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Check className="w-3 h-3 text-green-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-200">Unlimited bids & expressions</p>
                <p className="text-xs text-gray-500">Post as many buying bids as you need</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Check className="w-3 h-3 text-green-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-200">Priority farmer matching</p>
                <p className="text-xs text-gray-500">Get matched with top-rated farmers first</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="w-5 h-5 rounded-full bg-green-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Check className="w-3 h-3 text-green-400" />
              </div>
              <div>
                <p className="text-sm font-medium text-gray-200">Advanced analytics</p>
                <p className="text-xs text-gray-500">Track market trends and pricing data</p>
              </div>
            </div>
          </div>

          <div className="px-6 pb-6 space-y-3">
            <Button
              onClick={() => handleUpgrade("pro")}
              loading={loading}
              className="w-full bg-primary text-primary-foreground border-none shadow-lg shadow-primary/30"
              size="lg"
            >
              Upgrade Now <ArrowRight className="w-4 h-4" />
            </Button>
            <Button onClick={onClose} variant="outline" className="w-full" size="lg">
              View Plans
            </Button>
            <p className="text-xs text-gray-500 text-center">Tokens reset monthly. Cancel anytime.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
