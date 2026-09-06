import type { Metadata } from "next";
import { Shield, FileText, Scale, Users, ShoppingBag, CreditCard, Cookie, Lock, AlertTriangle, MessageSquare, Star, Ban, Accessibility, HelpCircle } from "lucide-react";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Trust Center | iSpice",
  description:
    "Legal documents, privacy policies, and community guidelines for the iSpice marketplace.",
};

const sections = [
  {
    title: "Privacy",
    items: [
      { href: "/legal/privacy", label: "Privacy Policy", description: "How we collect, use, and protect your personal data", icon: FileText },
      { href: "/legal/data-rights", label: "Your Data Rights", description: "Access, correct, delete, and manage your data", icon: Lock },
      { href: "/legal/cookies", label: "Cookie Policy", description: "Cookies and tracking technologies we use", icon: Cookie },
    ],
  },
  {
    title: "Marketplace",
    items: [
      { href: "/legal/terms", label: "Terms of Service", description: "Rules governing use of iSpice", icon: Scale },
      { href: "/legal/farmer-terms", label: "Farmer Terms", description: "Additional terms for farmers on iSpice", icon: Users },
      { href: "/legal/trader-terms", label: "Trader Terms", description: "Additional terms for traders on iSpice", icon: Users },
      { href: "/legal/marketplace-standards", label: "Marketplace Standards", description: "Community guidelines and acceptable use", icon: ShoppingBag },
      { href: "/legal/refunds", label: "Refunds & Disputes", description: "Cancellation, refund, and dispute resolution", icon: CreditCard },
      { href: "/legal/reviews", label: "Review Policy", description: "Rules for reviews and ratings", icon: Star },
    ],
  },
  {
    title: "Safety & Security",
    items: [
      { href: "/legal/security", label: "Security & Disclosure", description: "Security practices and responsible disclosure", icon: Shield },
      { href: "/legal/age-policy", label: "Age & Safety", description: "Age requirements and child safety", icon: AlertTriangle },
      { href: "/legal/suspension", label: "Suspension & Appeals", description: "Account enforcement and appeal process", icon: Ban },
    ],
  },
  {
    title: "Legal",
    items: [
      { href: "/legal/user-content", label: "User Content & IP", description: "Ownership and intellectual property rights", icon: FileText },
      { href: "/legal/grievance", label: "Grievance Redressal", description: "How to raise concerns or complaints", icon: MessageSquare },
      { href: "/legal/accessibility", label: "Accessibility", description: "Our commitment to accessible design", icon: Accessibility },
    ],
  },
  {
    title: "Help",
    items: [
      { href: "/legal/faq", label: "Frequently Asked Questions", description: "Common questions about iSpice", icon: HelpCircle },
    ],
  },
];

export default function TrustCenterPage() {
  return (
    <div>
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center">
            <Shield className="h-5 w-5 text-primary" />
          </div>
          <h1 className="text-3xl font-bold text-foreground">Trust Center</h1>
        </div>
        <p className="text-muted-foreground text-lg leading-relaxed">
          iSpice is a marketplace connecting farmers, traders, and buyers in the spice industry.
          We believe in transparency about how we operate, collect data, and protect your rights.
        </p>
        <p className="text-sm text-muted-foreground mt-4">
          <strong>Last Updated:</strong> August 28, 2026 &middot; <strong>Effective:</strong> August 28, 2026
        </p>
      </div>

      {sections.map((section) => (
        <div key={section.title} className="mb-10">
          <h2 className="text-lg font-semibold text-foreground mb-4">{section.title}</h2>
          <div className="grid gap-3">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-start gap-4 p-4 rounded-xl border border-border hover:border-primary/30 hover:bg-muted/30 transition-all group"
                >
                  <div className="w-9 h-9 rounded-lg bg-muted flex items-center justify-center shrink-0 group-hover:bg-primary/10 transition-colors">
                    <Icon className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                  </div>
                  <div>
                    <p className="font-medium text-foreground group-hover:text-primary transition-colors">{item.label}</p>
                    <p className="text-sm text-muted-foreground mt-0.5">{item.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      <div className="mt-12 p-6 rounded-xl bg-muted/30 border border-border">
        <p className="text-sm text-muted-foreground leading-relaxed">
          These documents are provided for transparency and user information. They constitute drafts
          subject to review by a qualified legal professional before final publication.
          If you have questions about any policy, please contact us at support@spicyin.com.
        </p>
      </div>
    </div>
  );
}
