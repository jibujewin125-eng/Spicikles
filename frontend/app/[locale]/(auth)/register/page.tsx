"use client";
import { useTranslations } from "next-intl";
import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { User, Mail, Lock, AlertCircle, Sprout, TrendingUp, Leaf, ArrowRight } from "lucide-react";

export default function RegisterPage() {
  const t = useTranslations("auth");
  const { login, register } = useAuth();
  const router = useRouter();
  const locale = useLocale();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"farmer" | "trader">("farmer");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
    if (name.trim().length === 0) {
      setError("Please enter your name");
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      await register(email, password, role, name);
      const u = await login(email, password);
      router.push(u.role === "trader" ? `/${locale}/portal` : u.role === "admin" ? `/${locale}/admin` : `/${locale}/dashboard`);
    } catch (err: any) {
      setError(err?.message || "Registration failed");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-14 h-14 rounded-2xl bg-primary flex items-center justify-center mx-auto mb-4 shadow-lg shadow-primary/30">
            <Leaf className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-foreground">Create your account</h1>
          <p className="text-muted-foreground text-sm mt-1">Join the spice trading revolution</p>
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
