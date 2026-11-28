"use client";
import { useTranslations } from "next-intl";
import { useCallback, useState, FormEvent, useEffect, useRef } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { cn } from "@/lib/utils";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  Clock,
  AlertCircle,
} from "lucide-react";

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
    const timer = setInterval(() => setRemaining((r) => r - 1), 1000);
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

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState<{ text: string; type: "error" | "success" | "" }>({
    text: "",
    type: "",
  });
  const [loading, setLoading] = useState(false);
  const [rateLimitRetry, setRateLimitRetry] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; visible: boolean }>({
    text: "",
    visible: false,
  });
  const toastTimerRef = useRef<NodeJS.Timeout | null>(null);

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const termsRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const isEmailValid = email.includes("@") && email.includes(".") && email.length > 0;
  const isPasswordValid = password.length >= 8;
  const isFormValid = isEmailValid && isPasswordValid && termsAccepted;

  const showToast = useCallback((text: string) => {
    setToast({ text, visible: true });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast((t) => ({ ...t, visible: false })), 3200);
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setMessage({ text: "", type: "" });

    if (!isEmailValid) {
      setMessage({ text: "Enter a valid email address.", type: "error" });
      emailRef.current?.focus();
      return;
    }
    if (!isPasswordValid) {
      setMessage({ text: "Your password must be at least 8 characters.", type: "error" });
      passwordRef.current?.focus();
      return;
    }
    if (!termsAccepted) {
      setMessage({ text: "Please accept the terms to continue.", type: "error" });
      termsRef.current?.focus();
      return;
    }

    setLoading(true);
    try {
      // Use farmer as default role for now; role selection can be added back if needed
      await register(email, password, "farmer", email.split("@")[0], password);
      const u = await login(email, password);
      router.push(
        u.role === "trader"
          ? `/${locale}/portal`
          : u.role === "admin"
          ? `/${locale}/admin`
          : `/${locale}/dashboard`
      );
    } catch (err: any) {
      const msg = err?.message || "Registration failed";
      setMessage({ text: msg, type: "error" });
      const retry = parseRetryAfter(msg);
      if (retry) setRateLimitRetry(retry);
    } finally {
      setLoading(false);
    }
  };

  const handleSocialClick = (provider: "Google" | "Apple") => {
    showToast(`${provider} sign-in is a demo here. Connect your OAuth provider to enable it.`);
  };

  const handleLegalClick = (legal: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    showToast(`${legal} page has not been connected yet.`);
  };

  const handleDemoLogin = (e: React.MouseEvent) => {
    e.preventDefault();
    showToast("Connect this link to your Spicikles login page.");
  };

  const handleHomeClick = (e: React.MouseEvent) => {
    e.preventDefault();
    showToast("Connect this link to your Spicikles home page.");
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-[var(--bg-canvas)]">
      {/* Subtle ambient background shapes matching reference */}
      <style jsx global>{`
        html {
          min-height: 100%;
          background: var(--bg-canvas);
        }
        body {
          min-height: 100vh;
          margin: 0;
          overflow-x: hidden;
          background:
            radial-gradient(ellipse at 50% 57%, rgba(39,53,43,.16), transparent 47%),
            linear-gradient(135deg, #070908 0%, #0b0e0c 52%, #080a09 100%);
        }
        body::before,
        body::after {
          content: "";
          position: fixed;
          z-index: -1;
          pointer-events: none;
          filter: blur(.2px);
        }
        body::before {
          width: min(60vw, 840px);
          height: min(60vw, 840px);
          top: -40vw;
          right: -20vw;
          border-radius: 8% 0 0 100%;
          transform: rotate(18deg);
          background: linear-gradient(145deg, rgba(255,255,255,.03) 9%, rgba(190,197,192,.25) 38%, rgba(255,255,255,.08) 58%, rgba(0,0,0,.12) 75%);
          box-shadow: inset 22px 0 48px rgba(255,255,255,.08), 0 28px 90px rgba(0,0,0,.45);
        }
        body::after {
          width: min(57vw, 790px);
          height: min(57vw, 790px);
          left: -34vw;
          bottom: -43vw;
          border-radius: 0 100% 0 0;
          transform: rotate(-12deg);
          background: linear-gradient(34deg, rgba(255,255,255,.01) 12%, rgba(198,205,200,.26) 45%, rgba(255,255,255,.065) 63%, rgba(0,0,0,.2) 82%);
          box-shadow: inset -14px 12px 38px rgba(255,255,255,.07), 20px -10px 80px rgba(0,0,0,.35);
        }

        /* Mobile responsive styles (matching reference HTML) */
        @media (max-width: 560px) {
          .home-link { top: 19px; left: 18px; }
          .page { width: min(100% - 40px, 512px); padding-top: 82px; padding-bottom: 26px; }
          .brand-mark { margin-bottom: 21px; }
          .social-row { gap: 10px; }
          .social-button { padding: 0 8px; gap: 8px; font-size: 12px; }
          .divider { margin: 23px 0; }
          .field { margin-bottom: 16px; }
          .submit-button { height: 49px; }
          body::before { width: 100vw; height: 100vw; top: -65vw; right: -48vw; }
          body::after { width: 100vw; height: 100vw; left: -62vw; bottom: -66vw; }
        }

        @media (max-height: 760px) and (min-width: 561px) {
          .page { padding-top: 66px; }
          .brand-mark { margin-bottom: 17px; }
          .login-prompt { margin-bottom: 21px; }
          .divider { margin: 21px 0; }
          .field { margin-bottom: 16px; }
          .footer { margin-top: 20px; }
        }
      `}</style>

      {/* Home link - top left */}
      <a
        href={`/${locale}`}
        onClick={handleHomeClick}
        className="home-link fixed top-7 left-7 lg:top-8 lg:left-8 z-10 inline-flex items-center gap-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors text-sm font-medium"
        aria-label={t("home")}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="m14.5 5-7 7 7 7" />
        </svg>
        <span className="hidden sm:inline">{t("home")}</span>
      </a>

      <main className="page w-full max-w-[512px] mx-auto px-4" id="home">
        {/* Brand mark */}
        <div className="flex justify-center mb-6">
          <div
            className="brand-mark relative w-12 h-12 flex items-center justify-center rounded-2xl border border-white/14 bg-white/5 shadow-[0_8px_30px_rgba(0,0,0,0.25)] backdrop-blur-sm"
            aria-label="Spicikles logo"
          >
            <BrandLogo variant="symbol" size={28} />
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-center text-3xl sm:text-[29px] font-semibold tracking-tight text-[var(--text-primary)] mb-4">
          Create your Spicikles account
        </h1>

        {/* Login prompt */}
        <p className="text-center text-[var(--text-muted)] text-sm mb-7">
          Already have an account?{" "}
          <Link
            href={`/${locale}/login`}
            onClick={handleDemoLogin}
            className="text-[var(--text-primary)] font-semibold underline underline-offset-2 hover:text-[var(--brand-500)] transition-colors"
          >
            Sign in
          </Link>
        </p>

        {/* Social buttons row - custom styled to match reference exactly */}
        <div className="social-row grid grid-cols-2 gap-4 mb-7" role="group" aria-label="Sign up with a provider">
          <button
            type="button"
            className="social-button h-12 min-h-[49px] gap-3 bg-[rgba(37,40,38,0.94)] border border-white/9 hover:bg-[var(--bg-surface)] hover:border-white/20 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.035),0_5px_18px_rgba(0,0,0,0.12)] text-[var(--text-primary)] font-semibold rounded-[15px] flex items-center justify-center px-4"
            onClick={() => handleSocialClick("Google")}
            disabled={loading}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path fill="#4285F4" d="M21.35 12.23c0-.72-.06-1.42-.18-2.09H12v3.96h5.24a4.48 4.48 0 0 1-1.94 2.94v2.45h3.14c1.84-1.7 2.91-4.2 2.91-7.26Z" />
              <path fill="#34A853" d="M12 21.6c2.63 0 4.84-.87 6.45-2.36l-3.14-2.45c-.87.58-1.98.93-3.31.93-2.54 0-4.69-1.71-5.46-4.02H3.3v2.52A9.74 9.74 0 0 0 12 21.6Z" />
              <path fill="#FBBC05" d="M6.54 13.7A5.85 5.85 0 0 1 6.23 12c0-.59.1-1.16.31-1.7V7.78H3.3A9.6 9.6 0 0 0 2.27 12c0 1.55.37 3.01 1.03 4.22l3.24-2.52Z" />
              <path fill="#EA4335" d="M12 6.28c1.43 0 2.71.49 3.72 1.47l2.79-2.79C16.84 3.37 14.63 2.4 12 2.4a9.74 9.74 0 0 0-8.7 5.38l3.24 2.52c.77-2.31 2.92-4.02 5.46-4.02Z" />
            </svg>
            <span>Continue with Google</span>
          </button>
          <button
            type="button"
            className="social-button h-12 min-h-[49px] gap-3 bg-[rgba(37,40,38,0.94)] border border-white/9 hover:bg-[var(--bg-surface)] hover:border-white/20 transition-all duration-200 hover:-translate-y-0.5 active:translate-y-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.035),0_5px_18px_rgba(0,0,0,0.12)] text-[var(--text-primary)] font-semibold rounded-[15px] flex items-center justify-center px-4"
            onClick={() => handleSocialClick("Apple")}
            disabled={loading}
          >
            <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ flexShrink: 0 }}>
              <path d="M16.37 12.24c.02 2.13 1.87 2.84 1.89 2.85-.02.05-.3 1.03-.98 2.04-.59.87-1.21 1.73-2.18 1.75-.95.02-1.26-.56-2.35-.56-1.08 0-1.43.54-2.33.58-.94.04-1.65-.94-2.25-1.8-1.23-1.78-2.17-5.02-.91-7.21a3.48 3.48 0 0 1 2.93-1.78c.92-.02 1.79.62 2.35.62.55 0 1.59-.77 2.68-.66.46.02 1.76.18 2.59 1.39-.07.04-1.55.91-1.54 2.78ZM14.7 6.37c.49-.59.82-1.4.73-2.21-.71.03-1.57.47-2.08 1.06-.45.52-.85 1.34-.74 2.13.79.06 1.6-.4 2.09-.98Z" />
            </svg>
            <span>Continue with Apple</span>
          </button>
        </div>

        {/* Divider */}
        <div className="divider flex items-center gap-4 text-[var(--text-muted)] text-sm mb-7" role="separator" aria-label="or">
          <span className="flex-1 h-px bg-white/12" />
          <span>or</span>
          <span className="flex-1 h-px bg-white/12" />
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Email field */}
          <div className="field">
            <label htmlFor="email" className="block text-sm text-[#b8beb9] mb-2">
              Email
            </label>
            <div className="relative">
              <Input
                ref={emailRef}
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loading}
                className="w-full h-[50px] pl-4 pr-4 bg-[linear-gradient(180deg,rgba(34,37,35,0.95),rgba(27,30,28,0.98))] border border-white/13 rounded-[15px] text-[var(--text-primary)] placeholder:text-[#777f79] focus:border-[rgba(34,197,94,0.75)] focus:outline-none focus:ring-3 focus:ring-[rgba(34,197,94,0.11)] focus:ring-offset-0 focus:ring-offset-[var(--bg-canvas)] shadow-[inset_0_1px_3px_rgba(0,0,0,0.28),0_1px_0_rgba(255,255,255,0.025)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          {/* Password field */}
          <div className="field">
            <label htmlFor="password" className="block text-sm text-[#b8beb9] mb-2">
              Password
            </label>
            <div className="relative">
              <Input
                ref={passwordRef}
                id="password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Create a password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                disabled={loading}
                className="w-full h-[50px] pl-4 pr-14 bg-[linear-gradient(180deg,rgba(34,37,35,0.95),rgba(27,30,28,0.98))] border border-white/13 rounded-[15px] text-[var(--text-primary)] placeholder:text-[#777f79] focus:border-[rgba(34,197,94,0.75)] focus:outline-none focus:ring-3 focus:ring-[rgba(34,197,94,0.11)] focus:ring-offset-0 focus:ring-offset-[var(--bg-canvas)] shadow-[inset_0_1px_3px_rgba(0,0,0,0.28),0_1px_0_rgba(255,255,255,0.025)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <button
                type="button"
                className="absolute right-4 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center text-[#929a94] hover:text-[var(--text-primary)] transition-colors"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                disabled={loading}
              >
                {showPassword ? (
                  <EyeOff width="18" height="18" strokeWidth="1.6" />
                ) : (
                  <Eye width="18" height="18" strokeWidth="1.6" />
                )}
              </button>
            </div>
          </div>

          {/* Forgot password entry point — no extra information is collected. */}
          <div className="flex justify-end -mt-3">
            <Link
              href={`/${locale}/forgot-password`}
              className="text-xs font-medium text-[var(--brand-500)] hover:underline transition-colors"
            >
              {t("forgotPassword")}
            </Link>
          </div>

          {/* Terms agreement */}
          <label
            htmlFor="terms-check"
            className="flex items-start gap-3 text-sm text-[#aeb5af] leading-relaxed cursor-pointer relative"
          >
            <input
              ref={termsRef}
              id="terms-check"
              name="terms"
              type="checkbox"
              required
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              disabled={loading}
              className="mt-0.5 flex-none w-6 h-6 sm:w-5 sm:h-5 appearance-none rounded-[6px] border border-white/20 bg-[rgba(21,25,22,0.8)] cursor-pointer transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(34,197,94,0.8)] focus-visible:ring-offset-3 focus-visible:ring-offset-[var(--bg-canvas)]"
              style={{
                backgroundColor: termsAccepted ? "rgb(34, 197, 94)" : "rgba(21, 25, 22, 0.8)",
                borderColor: termsAccepted ? "rgb(34, 197, 94)" : "rgba(255, 255, 255, 0.2)",
              }}
            />
            {termsAccepted && (
              <svg
                className="absolute text-[#071109] w-3.5 h-3.5 pointer-events-none"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ marginTop: "2px", marginLeft: "6px" }}
              >
                <polyline points="3 5 5 7 9 3" />
              </svg>
            )}
            <span>
              I agree to the{" "}
              <Link
                href="/legal/terms"
                className="text-[var(--text-primary)] underline underline-offset-3 hover:text-[var(--brand-500)] transition-colors"
              >
                Terms & Conditions
              </Link>{" "}
              and{" "}
              <Link
                href="/legal/privacy"
                className="text-[var(--text-primary)] underline underline-offset-3 hover:text-[var(--brand-500)] transition-colors"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {/* Submit button */}
          <Button
            ref={submitRef}
            type="submit"
            loading={loading}
            disabled={!isFormValid || !!rateLimitRetry}
            size="lg"
            className={cn(
              "submit-button w-full h-[49px] rounded-[15px] font-semibold text-base transition-all duration-200",
              isFormValid && !loading && !rateLimitRetry
                ? "bg-gradient-to-b from-[#39d56f] to-[#22b957] border border-[#42e47d]/50 text-[#041108] shadow-[0_7px_24px_rgba(24,180,82,0.16)] hover:from-[#4ae17e] hover:to-[#25c460] hover:-translate-y-0.5"
                : "bg-gradient-to-b from-[rgba(29,33,30,0.74)] to-[rgba(19,22,20,0.8)] border border-white/2.5 text-[#626b64] cursor-not-allowed"
            )}
          >
            Create account
            {isFormValid && !loading && (
              <ArrowRight className="w-4 h-4 ml-1" aria-hidden="true" />
            )}
          </Button>

          {/* Message area */}
          <p
            id="form-message"
            role="status"
            aria-live="polite"
            className={cn(
              "text-center text-sm leading-relaxed min-h-[19px] mt-3",
              message.type === "error" && "text-[#ff8585]",
              message.type === "success" && "text-[#75df9b]",
              !message.type && "text-[var(--text-muted)]"
            )}
          >
            {message.text}
          </p>
        </form>

        {/* Footer legal links */}
        <p className="footer text-center text-xs text-[#8e968f] leading-relaxed mt-7">
          By creating an account, you agree to our{" "}
          <Link
            href="/legal/terms"
            className="text-[#c1c8c2] underline underline-offset-3 hover:text-[var(--brand-500)] transition-colors"
          >
            Terms & Conditions
          </Link>{", "}
          <Link
            href="/legal/acceptable-use"
            className="text-[#c1c8c2] underline underline-offset-3 hover:text-[var(--brand-500)] transition-colors"
          >
            Acceptable Use Policy
          </Link>{", and "}
          <Link
            href="/legal/privacy"
            className="text-[#c1c8c2] underline underline-offset-3 hover:text-[var(--brand-500)] transition-colors"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </main>

      {/* Toast */}
      <div
        id="toast"
        role="status"
        aria-live="polite"
        className={cn(
          "fixed left-1/2 bottom-6 z-50 max-w-[calc(100%-32px)] px-4 py-3 rounded-[12px] border border-white/13 bg-[#1b211d] text-[#e9eee9] text-sm shadow-[0_12px_40px_rgba(0,0,0,0.35)] transform -translate-x-1/2 translate-y-2 opacity-0 pointer-events-none transition-all duration-200",
          toast.visible && "opacity-100 translate-y-0 pointer-events-auto"
        )}
      >
        {toast.text}
      </div>
    </div>
  );
}