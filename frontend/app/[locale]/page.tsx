import { getLocale } from "next-intl/server";
import Image from "next/image";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Bot, MapPin, ShieldCheck, ArrowRight, TrendingUp, Leaf, Sparkles } from "lucide-react";
import SpiciklesLogo from "@/components/SpiciklesLogo";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { Card, CardContent } from "@/components/ui/card";
import { MarketTicker } from "@/components/landing/MarketTicker";

const FEATURES_DATA = [
  {
    icon: Bot, title: "Profit Analysis",
    desc: "Analyse raw-to-processed yield, cost, break-even, and profitability for every batch.",
  },
  {
    icon: MapPin, title: "Geolocation Discovery",
    desc: "Discover verified traders and active buying bids near your farm. Location-based matching for faster, cheaper logistics.",
  },
  {
    icon: ShieldCheck, title: "Verified Network",
    desc: "Every farmer and trader is verified. Transparent ratings, transaction history, and secure communication build trust at scale.",
    settlementTimeframe: "TODO: real payout settlement timeframe",
    paymentGuarantee: "TODO: real default payment guarantee terms",
  },
];

export default async function LandingPage() {
  const locale = await getLocale();

  return (
    <div className="overflow-hidden bg-background">
      {/* HERO — full-bleed spice-grove image, scrim for legibility, no device chrome */}
      <section className="hero-on-image relative isolate flex min-h-[100svh] flex-col overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <Image
            src="/images/landing-bg.png"
            alt=""
            className="w-full h-full object-cover"
            fill
            sizes="100vw"
            priority
            decoding="async"
            aria-hidden="true"
          />
          {/* Dark gradient keeps every word readable over the photograph */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/85 via-black/55 to-black/80" />
          {/* Restrained brand-green glow behind the headline */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(22,101,52,0.18)_0%,transparent_55%)]" />
        </div>

        {/* Top bar: the app's real logo (untouched) and the real guest sign-in */}
        <div className="flex items-center justify-between gap-4 px-6 pt-6 sm:px-10 sm:pt-8">
          <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4">
            <Link href={`/${locale}`} aria-label="Spicikles home" className="shrink-0">
              <SpiciklesLogo height={36} className="h-9 w-auto" />
            </Link>
            {/* Always rendered: the old auth-gated action vanished while
                /auth/me was loading or unavailable, leaving no way in. */}
            <Link
              href={`/${locale}/login`}
              className="btn-secondary shrink-0 px-5 py-2.5 text-sm sm:px-6"
            >
              Sign in
            </Link>
          </div>
        </div>

        {/* Hero copy — mobile first, centred with generous width on larger screens */}
        <div className="flex flex-1 flex-col justify-center px-6 pb-12 pt-16 sm:px-10 sm:pb-20 sm:pt-20">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-primary sm:text-sm">
                Kerala&apos;s spice marketplace
              </span>
              <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-6xl">
                Bridge the gap
                <br />
                <span className="gradient-text">between farmers &amp; traders</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
                Direct access to verified buyers, live market rates and smarter decisions — built for the spice economy.
              </p>

              <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href={`/${locale}/register`}
                  className="btn-primary w-full justify-center px-8 py-3.5 text-base font-semibold sm:w-auto"
                >
                  <Leaf className="w-5 h-5 mr-2" /> Get Started <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Link
                    href={`/${locale}/register?role=farmer`}
                    className="btn-secondary w-full justify-center rounded-full px-6 py-3 text-sm sm:w-auto"
                  >
                    I am a Farmer
                  </Link>
                  <Link
                    href={`/${locale}/register?role=trader`}
                    className="btn-secondary w-full justify-center rounded-full px-6 py-3 text-sm sm:w-auto"
                  >
                    I am a Trader
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Live market tape — real rates and states, never hard-coded prices */}
        <div className="hero-ticker relative z-10 w-full">
          <MarketTicker className="border-border/40" />
        </div>
      </section>

      {/* FEATURES — the app's own copy and heading */}
      <section className="border-t border-border bg-surface/40 px-6 py-12 sm:px-10 sm:py-20">
        <div className="mx-auto max-w-7xl">
          <ScrollReveal className="mb-12 text-center">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5 text-sm font-semibold text-primary">
              <Sparkles className="w-4 h-4" />
              Why Spicikles
            </div>
            <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Built for the Spice Economy
            </h2>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Everything you need to trade smarter, faster, and more profitably.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3">
            {FEATURES_DATA.map((f, i) => (
              <ScrollReveal key={i} delay={i as 1 | 2 | 3}>
                <Card className="h-full border-border bg-surface/60 backdrop-blur-sm">
                  <CardContent className="flex h-full flex-col p-6 sm:p-8">
                    <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <f.icon className="w-6 h-6" />
                    </div>
                    <h3 className="mb-3 text-lg font-bold text-foreground">{f.title}</h3>
                    {(f.settlementTimeframe || f.paymentGuarantee) && (
                      <div className="mb-3 flex flex-col gap-1.5 text-xs text-muted-foreground">
                        {f.settlementTimeframe && (
                          <span className="flex items-center gap-1.5">
                            <span aria-hidden="true">⏱</span>
                            <span>{f.settlementTimeframe}</span>
                          </span>
                        )}
                        {f.paymentGuarantee && (
                          <span className="flex items-center gap-1.5">
                            <span aria-hidden="true">🛡</span>
                            <span>{f.paymentGuarantee}</span>
                          </span>
                        )}
                      </div>
                    )}
                    <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                  </CardContent>
                </Card>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA STRIP — unchanged */}
      <section className="px-6 py-12 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <ScrollReveal>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-accent/20 bg-accent/10 px-4 py-1.5 text-sm font-semibold text-accent">
              <TrendingUp className="w-4 h-4" />
              Free for Everyone
            </div>
            <h2 className="mb-4 text-2xl font-extrabold text-foreground sm:text-3xl">Ready to Trade Smarter?</h2>
            <p className="mx-auto mb-8 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Join the platform built for Kerala&apos;s spice heritage. All features <strong className="text-primary">unlocked</strong> — no credit card required.
            </p>
            <Link
              href={`/${locale}/register`}
              className="btn-primary px-8 py-3 text-base font-semibold shadow-[0_0_20px_rgb(22,101,52,0.35)]"
            >
              Create Free Account <ArrowRight className="w-4 h-4 ml-2" />
            </Link>
          </ScrollReveal>
        </div>
      </section>

    </div>
  );
}
