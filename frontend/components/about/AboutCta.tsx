"use client";

import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale, useTranslations } from "next-intl";
import { ArrowUpRight, Mail } from "lucide-react";
import { ScrollReveal } from "@/components/ui/ScrollReveal";
import { useAuth } from "@/lib/auth";

export function AboutCta() {
  const t = useTranslations("about");
  const locale = useLocale();
  const { authStatus } = useAuth();

  // Only shown to visitors who are not signed in.
  if (authStatus !== "unauthenticated") return null;

  return (
    <ScrollReveal className="text-center">
      <div className="relative bg-card rounded-2xl p-10 sm:p-14 border border-border overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-gradient-to-b from-transparent via-primary/5 to-transparent opacity-60" />
        <div className="relative">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-foreground tracking-tight mb-3">
            {t("cta.title")}
          </h2>
          <p className="text-muted-foreground mb-8">{t("cta.subtitle")}</p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              href={`/${locale}/register`}
              className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-primary text-primary-foreground font-bold rounded-xl hover:bg-brand-700 shadow-sm transition-colors"
            >
              {t("cta.button")}
              <ArrowUpRight className="w-4 h-4" />
            </Link>
            <Link
              href={`/${locale}/contact`}
              className="inline-flex items-center justify-center gap-2 px-8 py-4 bg-muted text-foreground font-bold rounded-xl hover:bg-muted/80 transition-colors"
            >
              <Mail className="w-4 h-4" />
              {t("contactLink")}
            </Link>
          </div>
          <p className="text-xs text-muted-foreground mt-6">
            {t("contactBody")}
          </p>
        </div>
      </div>
    </ScrollReveal>
  );
}