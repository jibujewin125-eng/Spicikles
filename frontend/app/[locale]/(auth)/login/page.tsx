"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Mail, Lock, AlertCircle, ArrowRight, Clock, KeyRound, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { api } from "@/lib/api";

function parseRetryAfter(message: string): number | null {
  const match = message.match(/(\d+)h\s*(\d+)m/);
  if (match) return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60;
  const matchMin = message.match(/(\d+)m/);
  if (matchMin) return parseInt(matchMin[1]) * 60;
  return null;
}

function Countdown({ seconds }: { seconds: number }) {
  const [remaining, setRemaining] = useState(seconds);
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setRemaining(r => r - 1), 1000);
    return () => clearInterval(timer);
  }, [remaining]);
  const h = Math.floor(remaining / 3600);
  const m = Math.floor((remaining % 3600) / 60);
  const s = remaining % 60;
  return (
    <span className="font-mono text-xs">
      {h > 0 ? `${h}h ` : ""}{m}m {s.toString().padStart(2, "0")}s
    </span>
  );
}

type LoginStep = "credentials" | "2fa" | "forgot" | "recovery";

export default function LoginPage() {
  const t = useTranslations("auth");
  const { login } = useAuth();
  const router = useNavigationRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rateLimitRetry, setRateLimitRetry] = useState<number | null>(null);

  const [step, setStep] = useState<LoginStep>("credentials");
  const [tempToken, setTempToken] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [recoveryMessage, setRecoveryMessage] = useState("");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setRateLimitRetry(null);
    setLoading(true);
    try {
      const res = await api.post<{ access_token?: string; refresh_token?: string; requires_2fa?: boolean; detail?: string }>(
        "/auth/login",
        { email, password }
      );

      if (res.requires_2fa && res.access_token) {
        setTempToken(res.access_token);
        setStep("2fa");
        setLoading(false);
        return;
      }

      if (res.access_token && res.refresh_token) {
        const secure = window.location.protocol === "https:";
        document.cookie = `access_token=${res.access_token}; path=/; samesite=lax; secure=${secure}; max-age=${15 * 60}`;
        document.cookie = `refresh_token=${res.refresh_token}; path=/; samesite=lax; secure=${secure}; max-age=${7 * 24 * 60 * 60}`;
        const u = await api.get<{ id: string; name?: string; email: string; role: string }>("/auth/me");
        const redirect = searchParams.get("redirect") ||
          (u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
        router.push(redirect);
        return;
      }

      setError("Login failed");
    } catch (err: any) {
      const msg = err?.message || "Login failed";
      setError(msg);
      const retry = parseRetryAfter(msg);
      if (retry) setRateLimitRetry(retry);
    } finally { setLoading(false); }
  };

  const handleVerify2FA = async () => {
    const code = totpCode || backupCode;
    if (!code) { setError("Enter a code"); return; }
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; refresh_token: string }>(
        "/auth/login/2fa",
        { temp_token: tempToken, code }
      );
      const secure = window.location.protocol === "https:";
      document.cookie = `access_token=${res.access_token}; path=/; samesite=lax; secure=${secure}; max-age=${15 * 60}`;
      document.cookie = `refresh_token=${res.refresh_token}; path=/; samesite=lax; secure=${secure}; max-age=${7 * 24 * 60 * 60}`;
      const u = await api.get<{ id: string; name?: string; email: string; role: string }>("/auth/me");
      const redirect = searchParams.get("redirect") ||
        (u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || "Invalid code");
    } finally { setLoading(false); }
  };

  const handleRequestRecovery = async () => {
    if (!recoveryEmail) { setError("Enter your email"); return; }
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{ message: string }>("/auth/2fa/recovery-request", { email: recoveryEmail });
      setRecoveryMessage(res.message || "Recovery request sent to admin.");
    } catch (err: any) {
      setRecoveryMessage("If an account with that email exists, a recovery request has been sent to admin.");
    } finally { setLoading(false); }
  };

  const handleRecoveryVerify = async () => {
    if (!recoveryEmail || !backupCode) { setError("Enter your email and recovery code"); return; }
    setError("");
    setLoading(true);
    try {
      const res = await api.post<{ access_token: string; refresh_token: string }>(
        "/auth/2fa/recovery-verify",
        { email: recoveryEmail, code: backupCode }
      );
      const secure = window.location.protocol === "https:";
      document.cookie = `access_token=${res.access_token}; path=/; samesite=lax; secure=${secure}; max-age=${15 * 60}`;
      document.cookie = `refresh_token=${res.refresh_token}; path=/; samesite=lax; secure=${secure}; max-age=${7 * 24 * 60 * 60}`;
      const u = await api.get<{ id: string; name?: string; email: string; role: string }>("/auth/me");
      const redirect = searchParams.get("redirect") ||
        (u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || "Invalid recovery code");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <BrandLogo variant="symbol" size={56} />
          </div>
          <h1 className="text-2xl font-extrabold text-foreground">
            {step === "credentials" ? "Welcome back" : step === "2fa" ? "Two-Factor Authentication" : "Account Recovery"}
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            {step === "credentials" ? "Sign in to Spicikles" :
             step === "2fa" ? "Enter the 6-digit code from your authenticator app" :
             step === "forgot" ? "Use a backup code to sign in" :
             "Request account recovery from admin"}
          </p>
        </div>

        <div className="surface rounded-2xl p-6">
          {step === "credentials" && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2" style={{ animationDelay: "50ms" }}>
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <div className="flex-1">
                    <p>{error}</p>
                    {rateLimitRetry && (
                      <p className="flex items-center gap-1 mt-1 text-xs opacity-80">
                        <Clock className="h-3 w-3" /> Try again in <Countdown seconds={rateLimitRetry} />
                      </p>
                    )}
                  </div>
                </div>
              )}
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Email</label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                    placeholder="farmer@example.com"
                    className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="login-password"
                    name="password"
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="••••••••"
                    className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                  />
                </div>
              </div>
              <div>
                <Button
                  type="submit"
                  loading={loading}
                  disabled={!!rateLimitRetry}
                  className="w-full py-3.5 rounded-xl shadow-lg shadow-primary/30 hover:shadow-primary/50"
                  size="lg"
                >
                  Sign In <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </form>
          )}

          {step === "2fa" && (
            <div className="space-y-4">
              {error && (
                <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <p>{error}</p>
                </div>
              )}
              <div>
                <label htmlFor="totp-code" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">6-digit code</label>
                <div className="relative">
                  <ShieldCheck className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    id="totp-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={totpCode}
                    onChange={e => { setTotpCode(e.target.value.replace(/\D/g, "")); setBackupCode(""); }}
                    placeholder="000000"
                    autoFocus
                    className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground font-mono text-center text-lg tracking-[0.3em]"
                  />
                </div>
              </div>
              <Button
                onClick={handleVerify2FA}
                loading={loading}
                disabled={totpCode.length !== 6}
                className="w-full py-3.5 rounded-xl"
                size="lg"
              >
                Verify
              </Button>
              <div className="flex flex-col gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setStep("forgot"); setError(""); setTotpCode(""); }}>
                  <KeyRound className="h-4 w-4" /> Use a backup code instead
                </Button>
              </div>
            </div>
          )}

          {step === "forgot" && (
            <div className="space-y-4">
              {error && (
                <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <p>{error}</p>
                </div>
              )}
              <div>
                <label htmlFor="backup-code" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Backup code</label>
                <input
                  id="backup-code"
                  type="text"
                  maxLength={8}
                  value={backupCode}
                  onChange={e => { setBackupCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g, "")); setTotpCode(""); }}
                  placeholder="A1B2C3D4"
                  autoFocus
                  className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground font-mono text-center text-lg tracking-[0.3em]"
                />
              </div>
              <Button
                onClick={handleVerify2FA}
                loading={loading}
                disabled={backupCode.length !== 8}
                className="w-full py-3.5 rounded-xl"
                size="lg"
              >
                Verify Backup Code
              </Button>
              <Button variant="ghost" size="sm" className="w-full" onClick={() => { setStep("recovery"); setError(""); setBackupCode(""); }}>
                No backup codes? Request account recovery
              </Button>
              <Button variant="ghost" size="sm" className="w-full" onClick={() => { setStep("2fa"); setError(""); setBackupCode(""); }}>
                Back to authenticator code
              </Button>
            </div>
          )}

          {step === "recovery" && (
            <div className="space-y-4">
              {recoveryMessage ? (
                <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 text-sm text-foreground">
                  {recoveryMessage}
                </div>
              ) : (
                <>
                  {error && (
                    <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <p>{error}</p>
                    </div>
                  )}
                  <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-1">
                    <p className="text-xs text-muted-foreground">
                      We&apos;ll send a recovery request to our admin team. They will review your request and send you a 6-digit recovery code within 24 hours.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="recovery-email" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Your email</label>
                    <input
                      id="recovery-email"
                      type="email"
                      value={recoveryEmail}
                      onChange={e => setRecoveryEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                    />
                  </div>
                  <Button
                    onClick={handleRequestRecovery}
                    loading={loading}
                    disabled={!recoveryEmail}
                    className="w-full py-3.5 rounded-xl"
                    size="lg"
                  >
                    Send Recovery Request
                  </Button>
                  <div className="space-y-2">
                    <label htmlFor="admin-code" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Have a recovery code from admin?</label>
                    <input
                      id="admin-code"
                      type="text"
                      maxLength={6}
                      value={backupCode}
                      onChange={e => setBackupCode(e.target.value.replace(/\D/g, ""))}
                      placeholder="000000"
                      className="w-full px-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground font-mono text-center tracking-[0.3em]"
                    />
                    <Button
                      onClick={handleRecoveryVerify}
                      loading={loading}
                      disabled={backupCode.length !== 6 || !recoveryEmail}
                      className="w-full py-3 rounded-xl"
                      variant="outline"
                    >
                      Use Recovery Code
                    </Button>
                  </div>
                </>
              )}
              <Button variant="ghost" size="sm" className="w-full" onClick={() => { setStep("forgot"); setError(""); setRecoveryMessage(""); setBackupCode(""); setRecoveryEmail(""); }}>
                Back
              </Button>
            </div>
          )}

          {step === "credentials" && (
            <p className="text-center text-muted-foreground text-sm mt-6">
              Don&apos;t have an account?{" "}
              <Link href={`/${locale}/register`} className="text-primary hover:text-primary/80 font-medium">
                Create one
              </Link>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
