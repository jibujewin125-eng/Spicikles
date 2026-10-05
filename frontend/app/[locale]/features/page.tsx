import { getTranslations, getLocale } from "next-intl/server";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { TrendingUp, BrainCircuit, Map, Calendar, Bell, Languages, Sparkles } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

const FEATURE_DETAILS = [
  { icon: TrendingUp, titleKey: "liveRates" },
  { icon: BrainCircuit, titleKey: "profitCalc" },
  { icon: Map, titleKey: "traderMap" },
  { icon: Calendar, titleKey: "calendar" },
  { icon: Bell, titleKey: "notifications" },
  { icon: Languages, titleKey: "bilingual" },
];

export default async function FeaturesPage() {
  const t = await getTranslations("features");
  const locale = await getLocale();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      <ScrollReveal className="text-center mb-16">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Platform Features</span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-extrabold text-foreground tracking-tight mb-4">{t("title")}</h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-lg">{t("subtitle")}</p>
      </ScrollReveal>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {FEATURE_DETAILS.map((f, i) => (
          <ScrollReveal key={i} delay={(i % 3) as 1 | 2 | 3}>
            <div className="group bg-card rounded-2xl p-8 shadow-sm border border-border h-full">
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary transition-colors duration-300">
                <f.icon className="w-7 h-7 text-primary group-hover:text-primary-foreground transition-colors duration-300" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3">{t(`${f.titleKey}.title`)}</h3>
              <p className="text-muted-foreground leading-relaxed">{t(`${f.titleKey}.desc`)}</p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      <ScrollReveal className="mt-16 text-center">
        <Link
          href={`/${locale}/register`}
          className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-primary text-primary-foreground font-bold rounded-xl hover:shadow-xl hover:shadow-primary/30 transition-all"
        >
          <Sparkles className="w-4 h-4" />
          {t("cta")}
        </Link>
      </ScrollReveal>
    </div>
  );
}
