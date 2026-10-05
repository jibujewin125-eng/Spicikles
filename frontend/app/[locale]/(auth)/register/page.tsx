"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent, useEffect } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { User, Mail, Lock, AlertCircle, Sprout, TrendingUp, ArrowRight, Clock } from "lucide-react";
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

export default function RegisterPage() {
  const t = useTranslations("auth");
  const { login, register } = useAuth();
  const router = useNavigationRouter();
  const locale = useLocale();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [role, setRole] = useState<"farmer" | "trader">("farmer");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rateLimitRetry, setRateLimitRetry] = useState<number | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email.includes("@") || !email.includes(".")) {
      setError("Please enter a valid email address");
      setLoading(false);
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      setLoading(false);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      setLoading(false);
      return;
    }
    if (name.trim().length === 0) {
      setError("Please enter your name");
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      await register(email, password, role, name, confirmPassword);
      const u = await login(email, password);
      router.push(u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
    } catch (err: any) {
      const msg = err?.message || "Registration failed";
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
          <h1 className="text-2xl font-extrabold text-foreground">Create your account</h1>
          <p className="text-muted-foreground text-sm mt-1">Join the spice trading revolution</p>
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
              <label htmlFor="register-name" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Full Name</label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  required
                  autoComplete="name"
                  placeholder="Krishnan Nair"
                  className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                />
              </div>
            </div>
            <div className="" style={{ animationDelay: "150ms" }}>
              <label htmlFor="register-email" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="register-email"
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
              <label htmlFor="register-password" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="register-password"
                  name="password"
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Min. 8 characters"
                  className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                />
              </div>
              {password && password.length < 8 && (
                <p className="text-xs text-red-500 mt-1">Must be at least 8 characters</p>
              )}
            </div>
            <div className="" style={{ animationDelay: "225ms" }}>
              <label htmlFor="register-confirm-password" className="block text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                  id="register-confirm-password"
                  name="confirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                  autoComplete="new-password"
                  minLength={8}
                  placeholder="Confirm your password"
                  className="w-full pl-10 pr-4 py-3 bg-muted/30 border border-border rounded-xl focus:ring-2 focus:ring-primary/30 focus:outline-none text-foreground placeholder:text-muted-foreground"
                />
              </div>
              {confirmPassword && password !== confirmPassword && (
                <p className="text-xs text-red-500 mt-1">Passwords do not match</p>
              )}
            </div>

            <div className="space-y-1.5" style={{ animationDelay: "250ms" }}>
              <label className="block text-xs font-medium text-muted-foreground uppercase tracking-wider">I am a...</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRole("farmer")}
                  className={`py-3 rounded-lg text-sm font-semibold transition-all border flex items-center justify-center gap-2 ${
                    role === "farmer"
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/30 text-muted-foreground border-border hover:border-primary/30 hover:text-primary"
                  }`}
                >
                  <Sprout className="w-4 h-4" />
                  Farmer
                </button>
                <button
                  type="button"
                  onClick={() => setRole("trader")}
                  className={`py-3 rounded-lg text-sm font-semibold transition-all border flex items-center justify-center gap-2 ${
                    role === "trader"
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-muted/30 text-muted-foreground border-border hover:border-primary/30 hover:text-primary"
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  Trader
                </button>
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
                Create Account <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>

          <p className="text-center text-muted-foreground text-sm mt-6" style={{ animationDelay: "350ms" }}>
            Already have an account?{" "}
            <Link href={`/${locale}/login`} className="text-primary hover:text-primary/80 font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
