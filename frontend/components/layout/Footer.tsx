'use client';
import { useEffect, useState } from "react";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { usePathname } from "next/navigation";
import { Mail, Phone, MapPin, Globe, ExternalLink, Share2, Hash } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

/**
 * Platform name and support address, read from the administrators' settings.
 *
 * Both values are seeded to exactly what this component used to hardcode, and are
 * used as the fallback here, so the footer renders identically until somebody
 * deliberately changes one in the console - and keeps rendering correctly if the
 * settings cannot be read at all.
 */
const FALLBACK_SUPPORT_EMAIL = "hello@spicikles.com";
const FALLBACK_DISPLAY_NAME = "Spicikles";

function usePublicSettings() {
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetch("/api/public/settings")
      .then((response) => (response.ok ? response.json() : null))
      .then((payload: { settings?: Record<string, unknown> } | null) => {
        if (!cancelled && payload?.settings) setSettings(payload.settings);
      })
      .catch(() => {
        // The footer's job is to render. A settings read that fails leaves the
        // built-in values in place rather than blanking the contact details.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const displayName =
    typeof settings?.["platform.display_name"] === "string"
      ? (settings["platform.display_name"] as string)
      : FALLBACK_DISPLAY_NAME;
  const supportEmail =
    typeof settings?.["platform.support_email"] === "string"
      ? (settings["platform.support_email"] as string)
      : FALLBACK_SUPPORT_EMAIL;

  return { displayName, supportEmail };
}

export function Footer() {
  const year = new Date().getFullYear();
  const pathname = usePathname();
  const locale = pathname.split("/")[1] || "en";
  const { displayName, supportEmail } = usePublicSettings();

  return (
    <footer className="relative mt-auto border-t border-border bg-card">
      <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-primary/5 to-transparent opacity-30" />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-16">
        {/* 2 → 3 → 5 columns: at 768px the five-column grid squeezed links
            ~2px past the viewport (measured doc scrollWidth 772). */}
        <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-10">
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
                <Mail size={14} className="text-primary" />{" "}
                <a href={`mailto:${supportEmail}`} className="hover:text-primary transition-colors">
                  {supportEmail}
                </a>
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
            &copy; {year} {displayName}. Built for Kerala&apos;s farmers &amp; traders.
          </p>
        </div>
      </div>
    </footer>
  );
}
