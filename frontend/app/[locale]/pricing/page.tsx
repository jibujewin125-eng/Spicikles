import { getTranslations, getLocale } from "next-intl/server";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Check, Sparkles } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { Card, CardContent } from "@/components/ui/card";

// TOKEN_SYSTEM_REMOVED — All paid plans removed. Everything is free and unlimited.
const FEATURES = [
  "Live Market Prices",
  "Interactive Trader Map",
  "Transaction Calendar",
  "Profit Analyser",
  "Advanced Analytics",
  "Priority Support",
];

export default async function PricingPage() {
  const t = await getTranslations("pricing");
  const locale = await getLocale();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <ScrollReveal className="text-center mb-16">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Completely Free</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight mb-4">{t("title")}</h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-lg">{t("subtitle")}</p>
      </ScrollReveal>

      <ScrollReveal>
        <Card className="relative z-10 border-primary/40">
          <CardContent className="p-8">
            <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-primary text-primary-foreground text-xs font-bold rounded-full whitespace-nowrap flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Always Free
            </div>
            <div className="text-center mb-6">
              <div className="text-3xl font-black text-foreground">₹0</div>
              <div className="text-muted-foreground text-sm">/mo — unlimited access</div>
            </div>

            <div className="text-center text-sm text-muted-foreground mb-6">
              No tokens. No subscriptions. All features unlocked.
            </div>

            <ul className="space-y-3 mb-8 max-w-sm mx-auto">
              {FEATURES.map((f, j) => (
                <li key={j} className="flex items-start gap-3 text-sm text-muted-foreground">
                  <Check className="w-4 h-4 text-brand-text flex-shrink-0 mt-0.5" />
                  {f}
                </li>
              ))}
            </ul>

            <Link
              href={`/${locale}/register`}
              className="block w-full text-center py-3 rounded-xl font-bold text-sm bg-primary text-primary-foreground hover:bg-brand-700 transition-colors max-w-sm mx-auto"
            >
              {t("cta")}
            </Link>
          </CardContent>
        </Card>
      </ScrollReveal>
    </div>
  );
}
