"use client";

import { useEffect, useState, FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/ui/BrandLogo";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { api } from "@/lib/api";

type TokenState = "reading" | "ready" | "missing";

export default function ResetPasswordPage() {
  const t = useTranslations("auth");
  const locale = useLocale();
  const [token, setToken] = useState("");
  const [tokenState, setTokenState] = useState<TokenState>("reading");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState("");
  const [invalidLink, setInvalidLink] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    // The link puts the token in the fragment so no server, proxy or Referer
    // header ever sees it. Read it once, then remove it from the visible URL.
    // State updates are deferred to a microtask: setting state synchronously
    // inside an effect causes a cascading render on hydration.
    const fragment = window.location.hash.replace(/^#/, "");
    const presented = new URLSearchParams(fragment).get("token") || "";
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    queueMicrotask(() => {
      if (presented.length >= 20 && presented.length <= 256) {
        setToken(presented);
        setTokenState("ready");
      } else {
        setTokenState("missing");
      }
    });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (tokenState !== "ready") return;
    if (password.length < 8 || password.length > 128) {
      setError("Password must be between 8 and 128 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setLoading(true);
    try {
      await api.post<{ message: string }>("/auth/reset-password", {
        token,
        new_password: password,
        confirm_password: confirmPassword,
      });
      setSuccess(true);
      // Keep the new password out of memory once it is no longer needed.
      setPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      if (err?.code === "INVALID_OR_EXPIRED_TOKEN") {
        setInvalidLink(true);
        setError(t("invalidToken"));
      } else if (err?.code === "BACKEND_OFFLINE") {
        setError(t("networkError"));
      } else {
        setError(err?.message || t("networkError"));
      }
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
            {t("resetTitle")}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {t("resetDescription")}
          </p>
        </div>

        <div className="surface rounded-2xl p-6">
          {success ? (
            <div className="space-y-4">
              <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 text-sm text-foreground flex items-start gap-3">
                <CheckCircle2 className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <p>{t("resetSuccess")}</p>
              </div>
              <Button asChild className="w-full py-3.5 rounded-xl" size="lg">
                <Link href={`/${locale}/login`}>{t("backToLogin")}</Link>
              </Button>
            </div>
          ) : tokenState === "missing" || invalidLink ? (
            <div className="space-y-4">
              <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-start gap-2" role="alert">
                <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <p className="flex-1">{t("invalidToken")}</p>
              </div>
              <Button asChild variant="outline" className="w-full py-3 rounded-xl" size="lg">
                <Link href={`/${locale}/forgot-password`}>
                  {t("requestAnotherLink")}
                </Link>
              </Button>
            </div>
          ) : tokenState === "reading" ? (
            <p className="text-sm text-muted-foreground text-center py-6">
              Checking your reset link&hellip;
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2" role="alert">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <p className="flex-1">{error}</p>
                </div>
              )}

              <div>
                <label htmlFor="reset-password" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  {t("newPassword")}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="reset-password"
                    name="new_password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Min. 8 characters"
                    className="w-full pl-10 pr-12 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t("hidePassword") : t("showPassword")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
                  {t("confirmPassword")}
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="reset-confirm-password"
                    name="confirm_password"
                    type={showConfirm ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    maxLength={128}
                    autoComplete="new-password"
                    placeholder="Confirm your password"
                    className="w-full pl-10 pr-12 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? t("hidePassword") : t("showPassword")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
                )}
              </div>

              <div className="flex items-start gap-2 bg-muted/40 border border-border rounded-lg p-3">
                <ShieldCheck className="w-4 h-4 mt-0.5 text-primary shrink-0" />
                <p className="text-xs text-muted-foreground">
                  This link expires in 20 minutes and can only be used once.
                </p>
              </div>

              <Button type="submit" loading={loading} className="w-full py-3.5 rounded-xl" size="lg">
                Set new password <Lock className="w-4 h-4" />
              </Button>

              <p className="text-center text-muted-foreground text-sm">
                <Link href={`/${locale}/forgot-password`} className="text-primary hover:text-primary/80 font-medium">
                  {t("requestAnotherLink")}
                </Link>
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
