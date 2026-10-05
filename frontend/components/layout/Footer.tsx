'use client';
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { usePathname } from "next/navigation";
import { Mail, Phone, MapPin, Globe, ExternalLink, Share2, Hash } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

export function Footer() {
  const year = new Date().getFullYear();
  const pathname = usePathname();
  const locale = pathname.split("/")[1] || "en";

  return (
    <footer className="relative mt-auto border-t border-border bg-card">
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-primary/5 to-transparent opacity-30" />
      <div className="relative max-w-7xl mx-auto px-6 py-16">
        <div className="grid md:grid-cols-5 gap-10">
          <div className="md:col-span-1">
            <div className="flex items-center mb-4">
              <BrandLogo variant="full" size={32} />
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed max-w-xs">
              Built for the spice ecosystem. From farm to market, simplified.
            </p>
            <div className="flex gap-2 mt-6">
              {[
                { icon: Globe, label: "Website" },
                { icon: ExternalLink, label: "Social" },
                { icon: Share2, label: "Share" },
                { icon: Hash, label: "Community" },
              ].map((social, i) => (
                <a key={i} href="#" className="w-8 h-8 rounded-full bg-muted/30 border border-border flex items-center justify-center text-muted-foreground hover:text-primary hover:border-primary transition-all" title={social.label}>
                  <social.icon size={14} />
                </a>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-4">Platform</h4>
            <ul className="space-y-2.5">
              {[{ label: "Home", href: `/${locale}` }, { label: "About", href: `/${locale}/about` }, { label: "Features", href: `/${locale}/features` }, { label: "Pricing", href: `/${locale}/pricing` }, { label: "Contact", href: `/${locale}/contact` }].map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="text-sm text-muted-foreground hover:text-primary transition-colors">{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-4">For Farmers</h4>
            <ul className="space-y-2.5">
              {[{ label: "Dashboard", href: `/${locale}/dashboard` }, { label: "Calendar", href: `/${locale}/calendar` }, { label: "Profit Analyser", href: `/${locale}/calculator` }].map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="text-sm text-muted-foreground hover:text-primary transition-colors">{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-4">Legal</h4>
            <ul className="space-y-2.5">
              {[
                { label: "FAQ", href: "/legal/faq" },
                { label: "Privacy Policy", href: "/legal/privacy" },
                { label: "Terms of Service", href: "/legal/terms" },
                { label: "Cookie Policy", href: "/legal/cookies" },
                { label: "Trust Center", href: "/legal" },
              ].map((item) => (
                <li key={item.label}>
                  <Link href={item.href} className="text-sm text-muted-foreground hover:text-primary transition-colors">{item.label}</Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-foreground uppercase tracking-wider mb-4">Connect</h4>
            <ul className="space-y-2.5">
              <li className="text-sm text-muted-foreground flex items-center gap-2">
                <Mail size={14} className="text-primary" /> hello@spicikles.com
              </li>
              <li className="text-sm text-muted-foreground flex items-center gap-2">
                <Phone size={14} className="text-primary" /> +91 999 555 4321
              </li>
              <li className="text-sm text-muted-foreground flex items-center gap-2">
                <MapPin size={14} className="text-primary" /> Kochi, Kerala, India
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-border text-center">
          <p className="text-sm text-muted-foreground">
            &copy; {year} Spicikles. Built for Kerala&apos;s farmers &amp; traders.
          </p>
        </div>
      </div>
    </footer>
  );
}
