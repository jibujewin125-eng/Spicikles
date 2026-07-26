"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Mail, Lock, AlertCircle, Leaf, ArrowRight } from "lucide-react";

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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(email, password);
      const redirect = searchParams.get("redirect") ||
        (u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
      router.push(redirect);
    } catch (err: any) {
      setError(err?.message || "Login failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4 shadow-lg shadow-primary/30">
            <Leaf className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-foreground">Welcome back</h1>
          <p className="text-muted-foreground text-sm mt-1">Sign in to I Spice</p>
        </div>

        <div className="surface rounded-2xl p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-destructive/10 border border-destructive/30 text-destructive px-4 py-3 rounded-lg text-sm flex items-center gap-2" style={{ animationDelay: "50ms" }}>
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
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
