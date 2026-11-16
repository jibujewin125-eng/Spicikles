import { getLocale } from "next-intl/server";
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
      <section className="relative min-h-[70vh] sm:min-h-[90vh] flex flex-col items-center justify-center px-6 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(var(--bg-surface))] via-[hsl(var(--bg-canvas))] to-[hsl(var(--bg-canvas))]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(22,101,52,0.12)_0%,_transparent_70%)]" />

        <div className="relative max-w-4xl mx-auto text-center">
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
              <SignInAction locale={locale} />
            </div>
          </ScrollReveal>
        </div>

        {/* The market tape sits directly under the two role options, in
            the space between this headline and the next one. It carries
            the application's own prices, so the band is full width and
            the page's overflow is clipped by the section above it. */}
        <MarketTicker className="relative w-full -mx-6 mt-10 sm:mt-14" />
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
                <Card className="h-full">
                  <CardContent className="p-5 sm:p-8 h-full">
                    <div className="w-14 h-14 rounded-xl bg-primary/20 flex items-center justify-center mb-5">
                      <f.icon className="w-7 h-7 text-primary" />
                    </div>
                    <h3 className="text-xl font-bold text-foreground mb-3">{f.title}</h3>
                    <p className="text-muted-foreground leading-relaxed">{f.desc}</p>
                  </CardContent>
                </Card>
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

      <footer className="border-t border-border py-10 px-6">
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
