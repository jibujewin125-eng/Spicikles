import { getLocale } from "next-intl/server";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Bot, MapPin, ShieldCheck, ArrowRight, TrendingUp, Leaf, Sparkles } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";

const LiveRateCard = dynamic(() => import("@/components/rates/LiveRateCard"), {
  loading: () => (
    <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <div key={i} className="space-y-3 p-4">
          <div className="skeleton h-4 w-2/5" />
          <div className="skeleton h-8 w-3/5" />
          <div className="skeleton h-4 w-1/3" />
        </div>
      ))}
    </div>
  ),
});

const FEATURES_DATA = [
  {
    icon: Bot, title: "Profit Optimization",
    desc: "Smart algorithms analyze market trends, transport costs, and demand patterns to recommend the best buyer and maximize your margins.",
  },
  {
    icon: MapPin, title: "Geolocation Discovery",
    desc: "Discover verified traders and active buying bids near your farm. Location-based matching for faster, cheaper logistics.",
  },
  {
    icon: ShieldCheck, title: "Verified Network",
    desc: "Every farmer and trader is verified. Transparent ratings, transaction history, and secure communication build trust at scale.",
  },
];

export default async function LandingPage() {
  const locale = await getLocale();

  return (
    <div className="overflow-hidden bg-background">
      <section className="relative min-h-[70vh] sm:min-h-[90vh] flex items-center justify-center px-6 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(var(--bg-surface))] via-[hsl(var(--bg-canvas))] to-[hsl(var(--bg-canvas))]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(22,101,52,0.12)_0%,_transparent_70%)]" />

        <div className="relative max-w-4xl mx-auto text-center">
          <ScrollReveal>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-sm text-primary font-semibold mb-8">
              <span className="w-2 h-2 rounded-full bg-primary" />
              Live Market Data &middot; Updated Every 60s
            </div>
          </ScrollReveal>

          <ScrollReveal delay={1}>
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold mb-6 leading-tight">
              <span className="gradient-text">Bridge the gap</span>
              <br />
              <span className="text-foreground">between Farmers &amp; Traders</span>
            </h1>
            <p className="text-lg sm:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed">
              Connect directly with verified traders, access real-time commodity prices, and maximize your profits with data-driven market insights. Built exclusively for Kerala&apos;s spice ecosystem.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={`/${locale}/register`}
                className="btn-primary"
              >
                <Leaf className="w-5 h-5" /> I am a Farmer <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href={`/${locale}/register`}
                className="btn-secondary"
              >
                <TrendingUp className="w-5 h-5" /> I am a Trader <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <section className="relative -mt-10 sm:-mt-24 px-4 sm:px-6 pb-14 sm:pb-24">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal>
            <div className="surface rounded-2xl p-6 sm:p-8 shadow-xl">
              <div className="text-center mb-8">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-2">Live Market Rates</h2>
                <p className="text-muted-foreground">Real-time prices for cardamom, pepper, nutmeg, and turmeric, scraped daily at 6 AM IST.</p>
              </div>
              <LiveRateCard />
            </div>
          </ScrollReveal>
        </div>
      </section>

      <section className="py-14 sm:py-24 px-6 bg-surface/50 border-t border-border">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-4 border border-primary/30">
              <Sparkles className="w-4 h-4" />
              Built for the Spice Economy
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-4">Built for the Spice Economy</h2>
            <p className="text-lg text-muted-foreground max-w-2xl mx-auto">Everything you need to trade smarter, faster, and more profitably.</p>
          </ScrollReveal>

          <div className="grid md:grid-cols-3 gap-4 sm:gap-6">
            {FEATURES_DATA.map((f, i) => (
              <ScrollReveal key={i} delay={i as 1 | 2 | 3}>
                <div className="surface rounded-2xl p-5 sm:p-8 h-full">
                  <div className="w-14 h-14 rounded-xl bg-primary/20 flex items-center justify-center mb-5">
                    <f.icon className="w-7 h-7 text-primary" />
                  </div>
                  <h3 className="text-xl font-bold text-foreground mb-3">{f.title}</h3>
                  <p className="text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-14 sm:py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <ScrollReveal>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-semibold mb-6 border border-accent/20">
              <TrendingUp className="w-4 h-4" />
              Free for Everyone
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-foreground mb-4">Ready to Trade Smarter?</h2>
            <p className="text-lg text-muted-foreground mb-10 max-w-xl mx-auto">
              Join the platform built for Kerala&apos;s spice heritage. All features <strong className="text-primary">unlocked</strong> — no credit card required.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <Link
                href={`/${locale}/register`}
                className="btn-primary"
              >
                Create Free Account <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href={`/${locale}/features`}
                className="btn-secondary"
              >
                See All Features
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>
    </div>
  );
}
