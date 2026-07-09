'use client';
import { ArrowRight, Leaf, ShieldCheck, TrendingUp, MapPin, Sprout } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

interface LiveRate {
  name: string;
  price: string;
  change: string;
  trend: "up" | "down" | "neutral";
  glyph: string;
}

export default function Landing() {
  const router = useRouter();
  const [liveRates, setLiveRates] = useState<LiveRate[]>([]);

  useEffect(() => {
    fetch("/api/rates/live")
      .then(r => r.json())
      .then(data => {
        if (data?.rates) {
          const mapped = data.rates.map((r: any) => ({
            name: r.commodity,
            price: `₹${r.price_per_kg?.toFixed(0)}`,
            change: r.change || "0.0%",
            trend: (r.change || "").startsWith("-") ? "down" : "up",
            glyph: r.commodity?.charAt(0)?.toUpperCase() || "S",
          }));
          setLiveRates(mapped);
        }
      })
      .catch(() => {});
  }, []);

  const spices = [
    { name: "Cardamom", price: "₹2,771", change: "+2.4%", trend: "up" as const },
    { name: "Black Pepper", price: "₹614", change: "+0.8%", trend: "up" as const },
    { name: "Nutmeg", price: "₹1,020", change: "-1.2%", trend: "down" as const },
    { name: "Turmeric", price: "₹168", change: "+1.5%", trend: "up" as const },
  ];

  const defaultRates = liveRates.length > 0 ? liveRates : spices.map(s => ({
    name: s.name,
    price: s.price,
    change: s.change,
    trend: s.trend,
    glyph: s.name.charAt(0),
  }));

  return (
    <div className="flex flex-col min-h-screen bg-background">

      {/* ── Hero ── */}
      <section className="relative min-h-screen flex items-center overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-[hsl(var(--bg-surface))] via-[hsl(var(--bg-canvas))] to-[hsl(var(--bg-canvas))]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_rgba(22,101,52,0.12)_0%,_transparent_70%)]" />

        <div className="relative max-w-7xl mx-auto px-6 w-full">
          <div className="flex flex-col lg:flex-row items-center gap-16">
            <div className="lg:w-3/5 space-y-8">
              <div className="inline-flex items-center bg-primary/10 border border-primary/30 rounded-full px-4 py-1.5 text-primary text-sm font-semibold">
                <span className="w-2 h-2 rounded-full bg-primary mr-2 live-pulse" />
                Kerala's #1 Spice Intelligence Platform
              </div>

              <h1 className="text-5xl lg:text-7xl font-extrabold tracking-tight leading-tight">
                <span className="gradient-text">Trade spices</span>
                <br />
                at the <span className="gradient-text-gold">right price.</span>
              </h1>

              <p className="text-base text-muted-foreground max-w-xl leading-relaxed">
                Real-time spice prices, smart profit optimization, and a verified trader network — built for Kerala&apos;s farmers and traders.
              </p>

              <div className="flex flex-col sm:flex-row gap-4">
                <button
                  onClick={() => router.push("/register")}
                  className="btn-primary"
                >
                  <Sprout className="w-5 h-5" />
                  I am a Farmer
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <button
                  onClick={() => router.push("/register")}
                  className="btn-secondary"
                >
                  <TrendingUp className="w-5 h-5" />
                  I am a Trader
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>

              <div className="flex items-center gap-8 pt-4">
                {[
                  { value: "₹4.2 Cr", label: "Monthly Volume" },
                  { value: "8,400+", label: "Active Farmers" },
                  { value: "312", label: "Verified Traders" },
                ].map((stat, i) => (
                  <div key={i}>
                    <div className="text-2xl font-extrabold text-foreground">{stat.value}</div>
                    <div className="text-xs text-muted-foreground font-medium">{stat.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* ── Live Rates Card ── */}
            <div className="lg:w-2/5 w-full">
              <div className="surface rounded-2xl p-6 shadow-lg">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-lg font-bold text-foreground">Live Market Rates</h3>
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground bg-background/50 px-3 py-1 rounded-full">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary live-pulse" />
                    Updated Every 60s
                  </span>
                </div>
                <div className="space-y-3">
                  {defaultRates.map((rate, idx) => (
                    <div key={idx} className="surface-elevated rounded-2xl overflow-hidden">
                      <div className="p-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary font-extrabold text-lg">
                            {rate.glyph}
                          </div>
                          <div>
                            <div className="font-semibold text-foreground">{rate.name}</div>
                            <div className="text-xs text-muted-foreground">Grade A</div>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-extrabold text-foreground">{rate.price}</div>
                          <div className={`text-xs font-bold ${rate.trend === 'up' ? 'text-success' : rate.trend === 'down' ? 'text-destructive' : 'text-muted-foreground'}`}>
                            {rate.change}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Why I Spice ── */}
      <section className="py-24 px-6 bg-surface/50 border-t border-border">
        <div className="max-w-7xl mx-auto">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-4">
              <ShieldCheck className="w-4 h-4" />
              Trusted by 8,400+ Farmers
            </div>
            <h2 className="text-4xl font-extrabold text-foreground mb-4">Why choose I Spice?</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">We provide the tools necessary to make informed decisions and maximize your profits in the spice trade.</p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: TrendingUp, title: "Profit Optimization", desc: "Know exactly when and where to sell with our analytics engine factoring in transport costs." },
              { icon: MapPin, title: "Geolocation Discovery", desc: "Find verified buyers closest to your farm, reducing transportation costs and time to market." },
              { icon: ShieldCheck, title: "Verified Network", desc: "Trade with confidence. All traders on our platform undergo a strict verification process by administrators." }
            ].map((feat, i) => (
              <div key={i} className="surface rounded-2xl p-8 transition-all duration-300 hover:border-[hsl(var(--border-strong))]">
                <div className="w-14 h-14 rounded-xl bg-primary/20 flex items-center justify-center mb-6">
                  <feat.icon className="w-7 h-7 text-primary" />
                </div>
                <h3 className="text-xl font-bold text-foreground mb-3">{feat.title}</h3>
                <p className="text-muted-foreground leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ── */}
      <section className="py-24 px-6">
        <div className="max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-accent/10 text-accent text-sm font-semibold mb-6 border border-accent/20">
            <TrendingUp className="w-4 h-4" />
            Limited Free Tier
          </div>
          <h2 className="text-4xl font-extrabold text-foreground mb-4">Ready to Trade Smarter?</h2>
          <p className="text-lg text-muted-foreground mb-10 max-w-xl mx-auto">
            Get started with <span className="text-primary font-bold">free tokens</span> every month. No credit card required.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/en/register"
              className="btn-primary"
            >
              Create Free Account
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/en/features"
              className="btn-secondary"
            >
              See All Features
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
