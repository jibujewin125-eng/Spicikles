import { getLocale } from "next-intl/server";
import Image from "next/image";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Bot, MapPin, ShieldCheck, ArrowRight, TrendingUp, Leaf, Sparkles } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { Card, CardContent } from "@/components/ui/card";
import { MarketTicker } from "@/components/landing/MarketTicker";
import { SignInAction } from "@/components/landing/SignInAction";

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
  },
];

export default async function LandingPage() {
  const locale = await getLocale();

  return (
    <div className="overflow-hidden bg-background">
      {/* HERO — full-bleed section with background image and dark overlay for text readability */}
      <section className="relative min-h-[85vh] sm:min-h-[100vh] flex flex-col items-center justify-center px-6 overflow-hidden">
        <div className="absolute inset-0 z-0">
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
          {/* Dark overlay so white text stays readable over any part of the image */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/80 via-black/60 to-black/40" />
          {/* Subtle brand-green glow behind the heading for depth */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,rgba(22,101,52,0.18)_0%,transparent_55%)]" />
        </div>

        <div className="relative z-10 max-w-4xl mx-auto text-center">
          <ScrollReveal delay={1}>
            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-foreground mb-6 leading-tight tracking-tight">
              <span className="gradient-text">Bridge the gap</span>
              <br />
              <span className="text-foreground">between Farmers &amp; Traders</span>
            </h1>
            <p className="text-lg sm:text-xl text-muted-foreground mb-10 max-w-2xl mx-auto leading-relaxed opacity-90">
              Connect directly with verified traders, access real-time commodity prices, and maximize your profits with data-driven market insights. Built exclusively for Kerala&apos;s spice ecosystem.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              {/* Primary CTA — single clear action */}
              <Link
                href={`/${locale}/register`}
                className="btn-primary w-full sm:w-auto px-8 py-3.5 text-base sm:text-lg font-semibold shadow-[0_0_20px_rgb(22,101,52,0.35)]"
              >
                <Leaf className="w-5 h-5 mr-2" /> Get Started <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
              {/* Secondary role buttons — mobile stacked, desktop inline */}
              <div className="mt-4 sm:mt-0 sm:flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <Link
                  href={`/${locale}/register?role=farmer`}
                  className="btn-secondary w-full sm:w-auto px-6 py-3 text-sm sm:text-base"
                >
                  <Leaf className="w-4 h-4 mr-2" /> I am a Farmer
                </Link>
                <Link
                  href={`/${locale}/register?role=trader`}
                  className="btn-secondary w-full sm:w-auto px-6 py-3 text-sm sm:text-base"
                >
                  <TrendingUp className="w-4 h-4 mr-2" /> I am a Trader
                </Link>
              </div>
              <div className="mt-4 sm:mt-0">
                <SignInAction locale={locale} />
              </div>
            </div>
          </ScrollReveal>
        </div>

        {/* Market tape sits at the bottom of the hero, readable over the image */}
        <div className="mt-12 sm:mt-16 relative z-10 w-full">
          <MarketTicker className="backdrop-blur-sm bg-surface/90 border-y border-border" />
        </div>
      </section>

      {/* FEATURES — clean grid on the canvas background */}
      <section className="py-12 sm:py-20 px-6 bg-surface/40 border-t border-border">
        <div className="max-w-7xl mx-auto">
          <ScrollReveal className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-4 border border-primary/30">
              <Sparkles className="w-4 h-4" />
              Built for the Spice Economy
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-4">Built for the Spice Economy</h2>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Everything you need to trade smarter, faster, and more profitably.
            </p>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
            {FEATURES_DATA.map((f, i) => (
              <ScrollReveal key={i} delay={i as 1 | 2 | 3}>
                <Card className="h-full border-border bg-surface/60 backdrop-blur-sm">
                  <CardContent className="p-6 sm:p-8 h-full flex flex-col">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mb-6 text-primary">
                      <f.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-lg font-bold text-foreground mb-3">{f.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed flex-1">{f.desc}</p>
                  </CardContent>
                </Card>
              </ScrollReveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA STRIP */}
      <section className="py-12 sm:py-20 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <ScrollReveal>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-semibold mb-6 border border-accent/20">
              <TrendingUp className="w-4 h-4" />
              Free for Everyone
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground mb-4">Ready to Trade Smarter?</h2>
            <p className="text-sm sm:text-base text-muted-foreground mb-8 max-w-xl mx-auto leading-relaxed">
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

      <footer className="border-t border-border py-8 sm:py-12 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6 text-sm text-muted-foreground">
          <p className="text-center sm:text-left">
            © {new Date().getFullYear()} Spicikles — Bridge between farmers and traders in Kerala&apos;s spice ecosystem.
          </p>
          <nav className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2" aria-label="Legal">
            <Link href={`/${locale}/about`} className="hover:text-foreground transition-colors">
              About Us
            </Link>
            <Link href="/legal/privacy" className="hover:text-foreground transition-colors">
              Privacy Policy
            </Link>
            <Link href="/legal/terms" className="hover:text-foreground transition-colors">
              Terms of Service
            </Link>
            <Link href={`/${locale}/contact`} className="hover:text-foreground transition-colors">
              Contact
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
