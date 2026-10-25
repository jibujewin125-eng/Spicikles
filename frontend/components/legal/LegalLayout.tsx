"use client";

import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { usePathname } from "next/navigation";
import { Shield, FileText, Scale, Users, ShoppingBag, CreditCard, Cookie, Lock, AlertTriangle, MessageSquare, Star, Ban, Accessibility, HelpCircle, ArrowLeft } from "lucide-react";

const legalSections = [
  { href: "/legal", label: "Trust Center", icon: Shield },
  { href: "/legal/privacy", label: "Privacy Policy", icon: FileText },
  { href: "/legal/terms", label: "Terms of Service", icon: Scale },
  { href: "/legal/farmer-terms", label: "Farmer Terms", icon: Users },
  { href: "/legal/trader-terms", label: "Trader Terms", icon: Users },
  { href: "/legal/marketplace-standards", label: "Marketplace Standards", icon: ShoppingBag },
  { href: "/legal/refunds", label: "Refund & Disputes", icon: CreditCard },
  { href: "/legal/cookies", label: "Cookie Policy", icon: Cookie },
  { href: "/legal/data-rights", label: "Data Rights", icon: Lock },
  { href: "/legal/grievance", label: "Grievance Redressal", icon: MessageSquare },
  { href: "/legal/security", label: "Security", icon: Shield },
  { href: "/legal/age-policy", label: "Age & Safety", icon: AlertTriangle },
  { href: "/legal/user-content", label: "User Content & IP", icon: FileText },
  { href: "/legal/reviews", label: "Review Policy", icon: Star },
  { href: "/legal/suspension", label: "Suspension & Appeals", icon: Ban },
  { href: "/legal/accessibility", label: "Accessibility", icon: Accessibility },
  { href: "/legal/faq", label: "FAQ", icon: HelpCircle },
];

export default function LegalLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-8 transition-colors">
          <ArrowLeft className="h-4 w-4" />
          Back to Spicikles
        </Link>

        {/* Mobile/tablet: horizontal scrollable chips so 17 links never push
            the policy content below the fold. */}
        <nav
          className="lg:hidden -mx-4 px-4 pb-4 flex gap-2 overflow-x-auto scrollbar-hide"
          aria-label="Legal sections"
        >
          {legalSections.map((section) => {
            const active = pathname === section.href;
            const Icon = section.icon;
            return (
              <Link
                key={section.href}
                href={section.href}
                className={`flex shrink-0 items-center gap-2 px-3 py-2 rounded-full border text-sm transition-colors ${
                  active
                    ? "bg-primary/10 border-primary/30 text-primary font-medium"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {section.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-12">
          <aside className="hidden lg:block lg:w-64 shrink-0">
            <nav className="lg:sticky lg:top-8 space-y-1">
              {legalSections.map((section) => {
                const active = pathname === section.href;
                const Icon = section.icon;
                return (
                  <Link
                    key={section.href}
                    href={section.href}
                    className={`flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${
                      active
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {section.label}
                  </Link>
                );
              })}
            </nav>
          </aside>

          <main className="flex-1 min-w-0 max-w-3xl">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
