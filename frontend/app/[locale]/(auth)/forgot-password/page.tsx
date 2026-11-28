"use client";

import { useState, FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { AlertCircle, ArrowRight, CheckCircle2, Mail } from "lucide-react";
import { api } from "@/lib/api";

export default function ForgotPasswordPage() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.includes("@") || !email.includes(".")) {
      setError("Please enter a valid email address");
      return;
    }
    setLoading(true);
    try {
      // The response is intentionally generic — it never reveals whether the
      // address belongs to an account. Always show the same confirmation.
      await api.post<{ message: string }>("/auth/forgot-password", {
        email: email.trim().toLowerCase(),
      });
      setSent(true);
    } catch {
      // Even a transport or proxy error must not produce a different
      // confirmation: the response is the non-disclosure contract.
      setSent(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <BrandLogo variant="symbol" size={56} />
          </div>
          <h1 className="text-2xl font-extrabold text-foreground">
            {t("forgotTitle")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("forgotDescription")}
          </p>
        </div>

        <div className="surface rounded-2xl p-6">
          {sent ? (
            <div className="space-y-4">
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 text-sm text-foreground flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <p>{t("genericRequestSent")}</p>
              </div>
              <Button asChild variant="outline" className="w-full py-3 rounded-xl" size="lg">
                <Link href={`/${locale}/login`}>{t("backToLogin")}</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2" role="alert">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <p className="flex-1">{error}</p>
                </div>
              )}
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  {t("emailAddress")}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="forgot-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    maxLength={254}
                    placeholder="farmer@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>
              <Button type="submit" loading={loading} className="w-full py-3.5 rounded-xl" size="lg">
                {t("sendResetLink")} <ArrowRight className="w-4 h-4" />
              </Button>
              <p className="text-center text-muted-foreground text-sm">
                <Link href={`/${locale}/login`} className="text-primary hover:text-primary/80 font-medium">
                  {t("backToLogin")}
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
