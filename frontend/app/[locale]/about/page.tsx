import { getTranslations } from "next-intl/server";
import {
  Sprout,
  TrendingUp,
  LineChart,
  Map,
  Calendar,
  MessageSquare,
  Store,
  Handshake,
} from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { AboutCta } from "@/components/about/AboutCta";

const AUDIENCE = [
  { key: "farmers", icon: Sprout },
  { key: "traders", icon: Store },
  { key: "buyers", icon: Handshake },
] as const;

const FEATURES = [
  { key: "marketplace", icon: Store },
  { key: "rates", icon: TrendingUp },
  { key: "profit", icon: LineChart },
  { key: "map", icon: Map },
  { key: "calendar", icon: Calendar },
  { key: "messages", icon: MessageSquare },
] as const;

const VALUES = [
  { key: "transparency", icon: TrendingUp },
  { key: "fairtrade", icon: Handshake },
  { key: "growth", icon: Sprout },
] as const;

export default async function AboutPage() {
  const t = await getTranslations("about");

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-24">
      {/* Hero */}
      <ScrollReveal className="text-center mb-20">
        <div className="flex items-center justify-center gap-2 mb-3">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">
            {t("eyebrow")}
          </span>
        </div>
        <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-foreground tracking-tight mb-6">
          {t("title")}
        </h1>
        <p className="text-muted-foreground max-w-2xl mx-auto text-lg leading-relaxed">
          {t("subtitle")}
        </p>
      </ScrollReveal>

      {/* Story */}
      <ScrollReveal className="max-w-3xl mx-auto mb-20">
        <div className="bg-card rounded-2xl p-8 sm:p-12 border border-border">
          <p className="text-xs font-bold text-primary uppercase tracking-[0.18em] mb-3">
            {t("story.title")}
          </p>
          <div className="space-y-5 font-serif text-lg leading-relaxed text-foreground/90">
            <p>{t("story.body")}</p>
            <p className="text-muted-foreground">{t("story.body2")}</p>
            <p className="text-muted-foreground">{t("story.body3")}</p>
          </div>
        </div>
      </ScrollReveal>

      {/* Audience */}
      <ScrollReveal className="text-center mb-12">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight mb-3">
          {t("audience.title")}
        </h2>
        <p className="text-muted-foreground">{t("audience.subtitle")}</p>
      </ScrollReveal>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-20">
        {AUDIENCE.map((a, i) => (
          <ScrollReveal key={a.key} delay={(i + 1) as 1 | 2 | 3}>
            <div className="group bg-card rounded-2xl p-8 border border-border h-full">
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary transition-colors duration-300">
                <a.icon className="w-7 h-7 text-primary group-hover:text-primary-foreground transition-colors duration-300" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3">
                {t(`audience.${a.key}.title`)}
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                {t(`audience.${a.key}.desc`)}
              </p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      {/* Features */}
      <ScrollReveal className="text-center mb-12">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight mb-3">
          {t("features.title")}
        </h2>
        <p className="text-muted-foreground">{t("features.subtitle")}</p>
      </ScrollReveal>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-20">
        {FEATURES.map((f, i) => (
          <ScrollReveal key={f.key} delay={(i % 3) as 1 | 2 | 3}>
            <div className="group bg-card rounded-2xl p-8 border border-border h-full">
              <div className="w-14 h-14 rounded-xl bg-primary/10 flex items-center justify-center mb-5 group-hover:bg-primary transition-colors duration-300">
                <f.icon className="w-7 h-7 text-primary group-hover:text-primary-foreground transition-colors duration-300" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3">
                {t(`features.${f.key}.title`)}
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                {t(`features.${f.key}.desc`)}
              </p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      {/* Values */}
      <ScrollReveal className="text-center mb-12">
        <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight mb-3">
          {t("values.title")}
        </h2>
        <p className="text-muted-foreground">{t("values.subtitle")}</p>
      </ScrollReveal>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-20">
        {VALUES.map((v, i) => (
          <ScrollReveal key={v.key} delay={(i + 1) as 1 | 2 | 3}>
            <div className="group bg-card rounded-2xl p-8 border border-primary/20 h-full text-center">
              <div className="w-14 h-14 mx-auto rounded-full bg-primary/10 flex items-center justify-center mb-5">
                <v.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="text-xl font-bold text-foreground mb-3">
                {t(`values.${v.key}.title`)}
              </h3>
              <p className="text-muted-foreground leading-relaxed">
                {t(`values.${v.key}.desc`)}
              </p>
            </div>
          </ScrollReveal>
        ))}
      </div>

      <AboutCta />
    </div>
  );
}