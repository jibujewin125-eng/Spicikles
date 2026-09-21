"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Mail, Lock, AlertCircle, ArrowRight, Clock } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";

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

export default function LoginPage() {
  const t = useTranslations("auth");
  const { login } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rateLimitRetry, setRateLimitRetry] = useState<number | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setRateLimitRetry(null);
    setLoading(true);
    try {
      const u = await login(email, password);
      const redirect = searchParams.get("redirect") ||
        (u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
      router.push(redirect);
    } catch (err: any) {
      const msg = err?.message || "Login failed";
      setError(msg);
      const retry = parseRetryAfter(msg);
      if (retry) setRateLimitRetry(retry);
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <BrandLogo variant="symbol" size={56} />
          </div>
          <h1 className="text-2xl font-extrabold text-foreground">Welcome back</h1>
          <p className="text-muted-foreground text-sm mt-1">Sign in to Spicikles</p>
        </div>

        <div className="surface rounded-2xl p-6">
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
            <div className="" style={{ animationDelay: "100ms" }}>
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
            <div className="" style={{ animationDelay: "200ms" }}>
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
            <div className="" style={{ animationDelay: "300ms" }}>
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

          <p className="text-center text-muted-foreground text-sm mt-6" style={{ animationDelay: "400ms" }}>
            Don&apos;t have an account?{" "}
            <Link href={`/${locale}/register`} className="text-primary hover:text-primary/80 font-medium">
              Create one
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
