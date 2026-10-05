"use client";

import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { Sprout, ArrowLeft } from "lucide-react";

interface NotFoundPageProps {
  /** Locale prefix, e.g. "/en". Pass undefined for the root (non-locale) page. */
  locale?: string;
}

export default function NotFoundPage({ locale }: NotFoundPageProps) {
  const homeHref = locale ? `/${locale}` : "/";

  return (
    <main className="relative min-h-screen bg-black text-white overflow-hidden flex flex-col">
      <style>{`
        @keyframes notfound-fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes notfound-float {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-3px); }
        }
        @keyframes notfound-glow {
          0%, 100% { opacity: 0.06; }
          50%      { opacity: 0.12; }
        }
        .notfound-fadeUp {
          opacity: 0;
          animation: notfound-fadeUp 500ms cubic-bezier(0.23, 1, 0.32, 1) forwards;
        }
        .notfound-d1 { animation-delay: 60ms; }
        .notfound-d2 { animation-delay: 120ms; }
        .notfound-d3 { animation-delay: 180ms; }
        .notfound-d4 { animation-delay: 240ms; }
        .notfound-d5 { animation-delay: 300ms; }
        .notfound-float { animation: notfound-float 6s ease-in-out infinite; }
        .notfound-glow { animation: notfound-glow 4s ease-in-out infinite; }

        @media (prefers-reduced-motion: reduce) {
          .notfound-fadeUp { animation: none; opacity: 1; }
          .notfound-float  { animation: none; }
          .notfound-glow   { animation: none; opacity: 0.09; }
        }
      `}</style>

      {/* ── Decorative radial glow ── */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, rgb(var(--brand-rgb)/0.07), transparent 50%)",
        }}
      />

      {/* ── Decorative leaf (bottom-right) ── */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-[420px] h-[420px] opacity-[0.06]"
        viewBox="0 0 400 400"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M320 80C320 80 260 160 200 200C140 240 80 280 80 280"
          stroke="#22c55e"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M200 200C220 160 280 100 340 80C280 120 220 180 200 200Z"
          stroke="#22c55e"
          strokeWidth="1"
          fill="#22c55e"
          fillOpacity="0.15"
        />
        <path
          d="M200 200C180 240 140 300 100 340C140 280 180 220 200 200Z"
          stroke="#22c55e"
          strokeWidth="1"
          fill="#22c55e"
          fillOpacity="0.1"
        />
        <path
          d="M200 200C220 240 260 300 300 340C260 280 220 220 200 200Z"
          stroke="#22c55e"
          strokeWidth="1"
          fill="#22c55e"
          fillOpacity="0.08"
        />
      </svg>

      {/* ── Header ── */}
      <header className="relative z-10 flex items-center justify-between px-8 sm:px-12 lg:px-16 pt-10 sm:pt-12">
        {/* Brand */}
        <Link
          href={homeHref}
          className="flex items-center gap-2.5 group"
          aria-label="Spicikles home"
        >
          <Sprout className="w-6 h-6 text-brand-500 group-hover:scale-105 transition-transform duration-200" />
          <span className="text-[15px] font-semibold tracking-tight text-white/90">
            Spicikles
          </span>
        </Link>

        {/* Brand phrase */}
        <p className="hidden sm:block text-[13px] tracking-[0.18em] uppercase text-white/30 font-medium">
          Trade&nbsp;·&nbsp;Grow&nbsp;·&nbsp;Prosper
        </p>
      </header>

      {/* ── Center content ── */}
      <div className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 pb-20">
        {/* Leaf icon */}
        <div className="notfound-fadeUp notfound-d1 notfound-float mb-6">
          <div className="relative">
            <Sprout
              className="w-12 h-12 text-brand-500"
              strokeWidth={1.5}
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full notfound-glow"
              style={{
                background:
                  "radial-gradient(circle, rgb(var(--brand-rgb)/0.35), transparent 70%)",
                filter: "blur(12px)",
              }}
            />
          </div>
        </div>

        {/* 404 */}
        <h1
          className="notfound-fadeUp notfound-d2 font-black leading-none tracking-tight select-none"
          style={{
            fontSize: "clamp(100px, 18vw, 170px)",
            color: "#22c55e",
            textShadow: "0 0 40px rgb(var(--brand-rgb)/0.15), 0 0 80px rgb(var(--brand-rgb)/0.06)",
          }}
        >
          404
        </h1>

        {/* Page Not Found */}
        <h2 className="notfound-fadeUp notfound-d3 text-[28px] sm:text-[36px] font-bold text-white mt-1 mb-3">
          Page Not Found
        </h2>

        {/* Description */}
        <p className="notfound-fadeUp notfound-d4 text-[15px] sm:text-[17px] text-white/40 max-w-[480px] text-center leading-relaxed mb-10">
          The page you&apos;re looking for doesn&apos;t exist
          <br className="hidden sm:block" />{" "}
          or may have been moved.
        </p>

        {/* CTA */}
        <Link
          href={homeHref}
          className="notfound-fadeUp notfound-d5 inline-flex items-center gap-2.5 h-[52px] px-8 rounded-full bg-primary text-primary-foreground text-[15px] font-semibold hover:bg-brand-700 active:scale-[0.97] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 focus-visible:ring-offset-black"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.5} />
          Go Back Home
        </Link>
      </div>
    </main>
  );
}
