import { getTranslations, getLocale } from "next-intl/server";
import Link from "next/link";
import { Check, Sparkles, Infinity } from "lucide-react";

const PLANS = [
  { nameKey: "free", price: "₹0", tokens: 2, features: ["Live Market Prices"], popular: false },
  { nameKey: "starter", price: "₹299", tokens: 50, features: ["Live Market Prices", "Interactive Trader Map", "Transaction Calendar", "Profit Calculator"], popular: true },
  { nameKey: "pro", price: "₹999", tokens: 200, features: ["Live Market Prices", "Interactive Trader Map", "Transaction Calendar", "Profit Calculator", "Advanced Analytics"], popular: false },
  { nameKey: "unlimited", price: "₹1,999", tokens: "∞", features: ["Live Market Prices", "Interactive Trader Map", "Transaction Calendar", "Profit Calculator", "Advanced Analytics", "Priority Support"], popular: false },
];

export default async function PricingPage() {
  const t = await getTranslations("pricing");
  const locale = await getLocale();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24 animate-in">
      <div className="text-center mb-16">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-primary live-pulse" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Simple Pricing</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight mb-4">{t("title")}</h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-lg">{t("subtitle")}</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 items-start">
        {PLANS.map((plan, i) => (
          <div
            key={i}
            className={`relative bg-card rounded-2xl p-6 border transition-all duration-300 ${
              plan.popular
                ? "border-primary/40 shadow-xl shadow-primary/20 scale-105 lg:scale-105 z-10"
                : "border-border shadow-sm hover:shadow-xl hover:-translate-y-1"
            }`}
          >
            {plan.popular && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-full shadow-lg whitespace-nowrap flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> Most Popular
              </div>
            )}
            <div className="mb-5">
              <h3 className="text-lg font-bold text-foreground mb-1">{t(`plans.${plan.nameKey}`)}</h3>
              <div className="flex items-baseline gap-1">
                <span className="text-3xl font-black text-foreground">{plan.price}</span>
                <span className="text-muted-foreground text-sm">/mo</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-primary font-bold text-sm mb-4 bg-primary/10 rounded-xl px-4 py-2.5 border border-primary/20">
              <Sparkles className="w-4 h-4" />
              <span>{typeof plan.tokens === "number" ? `${plan.tokens} tokens/mo` : <span className="inline-flex items-center gap-1"><Infinity className="w-4 h-4" /> tokens</span>}</span>
            </div>

            <ul className="space-y-3 mb-8">
              {plan.features.map((f, j) => (
                <li key={j} className="flex items-start gap-3 text-sm text-muted-foreground">
                  <Check className="w-4 h-4 text-success flex-shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>

            <Link
              href={`/${locale}/register`}
              className={`block w-full text-center py-3 rounded-xl font-bold transition-all text-sm ${
                plan.popular
                  ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg hover:shadow-primary/30"
                  : "bg-muted/30 border border-border text-foreground hover:border-primary hover:text-primary"
              }`}
            >
              {t("cta")}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
