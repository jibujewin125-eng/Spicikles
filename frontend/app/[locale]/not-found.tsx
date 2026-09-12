"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ShoppingBag, LayoutDashboard, MessageSquare } from "lucide-react";

export default function LocaleNotFound() {
  const params = useParams();
  const router = useRouter();
  const locale = (params?.locale as string) || "en";

  return (
    <div className="min-h-[85vh] flex flex-col items-center justify-center px-6 text-center overflow-hidden">
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(16px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .fade-up { animation: fadeUp 500ms cubic-bezier(0.23, 1, 0.32, 1) forwards; opacity: 0; }
        .fade-up-d1 { animation-delay: 80ms; }
        .fade-up-d2 { animation-delay: 160ms; }
        .fade-up-d3 { animation-delay: 240ms; }
        .fade-up-d4 { animation-delay: 320ms; }
        @keyframes float {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-8px) rotate(2deg); }
        }
        .float-anim { animation: float 4s ease-in-out infinite; }
      `}</style>

      {/* Illustration */}
      <div className="fade-up relative mb-8">
        <svg
          width="180"
          height="160"
          viewBox="0 0 180 160"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="float-anim"
        >
          {/* Main stem */}
          <path
            d="M90 140 C90 140 88 100 90 70 C92 40 90 20 90 20"
            stroke="url(#stemGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          {/* Left leaf 1 */}
          <path
            d="M90 95 C70 85 55 70 50 55 C55 70 70 80 90 85"
            fill="url(#leafGrad1)"
            opacity="0.9"
          />
          <path
            d="M90 90 C75 82 62 72 55 60"
            stroke="url(#leafStroke)"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Right leaf 1 */}
          <path
            d="M90 75 C110 65 125 50 130 35 C125 50 110 60 90 65"
            fill="url(#leafGrad2)"
            opacity="0.9"
          />
          <path
            d="M90 70 C105 62 118 52 125 40"
            stroke="url(#leafStroke)"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          {/* Left leaf 2 (smaller) */}
          <path
            d="M90 55 C78 48 68 38 65 28 C68 38 78 45 90 48"
            fill="url(#leafGrad1)"
            opacity="0.7"
          />
          {/* Right leaf 2 (smaller) */}
          <path
            d="M90 40 C102 33 112 23 115 13 C112 23 102 30 90 33"
            fill="url(#leafGrad2)"
            opacity="0.7"
          />
          {/* Question mark accent */}
          <g transform="translate(120, 100)">
            <circle cx="14" cy="14" r="16" fill="url(#qMarkBg)" opacity="0.15" />
            <text
              x="14"
              y="20"
              textAnchor="middle"
              fill="url(#qMarkGrad)"
              fontSize="22"
              fontWeight="900"
              fontFamily="var(--font-display), Georgia, serif"
            >
              ?
            </text>
          </g>
          {/* Small spice dots */}
          <circle cx="45" cy="50" r="3" fill="var(--turmeric)" opacity="0.6" />
          <circle cx="135" cy="30" r="2.5" fill="var(--turmeric-light)" opacity="0.5" />
          <circle cx="60" cy="25" r="2" fill="var(--cardamom-light)" opacity="0.4" />
          <defs>
            <linearGradient id="stemGrad" x1="90" y1="140" x2="90" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--cardamom)" />
              <stop offset="100%" stopColor="var(--cardamom-light)" />
            </linearGradient>
            <linearGradient id="leafGrad1" x1="50" y1="55" x2="90" y2="95" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--cardamom)" />
              <stop offset="100%" stopColor="var(--cardamom-light)" stopOpacity="0.8" />
            </linearGradient>
            <linearGradient id="leafGrad2" x1="130" y1="35" x2="90" y2="75" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="var(--cardamom-light)" stopOpacity="0.8" />
              <stop offset="100%" stopColor="var(--cardamom)" />
            </linearGradient>
            <linearGradient id="leafStroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--cardamom-light)" stopOpacity="0.5" />
              <stop offset="100%" stopColor="var(--turmeric)" stopOpacity="0.3" />
            </linearGradient>
            <linearGradient id="qMarkGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--turmeric)" />
              <stop offset="100%" stopColor="var(--turmeric-light)" />
            </linearGradient>
            <linearGradient id="qMarkBg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--turmeric)" />
              <stop offset="100%" stopColor="var(--cardamom-light)" />
            </linearGradient>
          </defs>
        </svg>
      </div>

      {/* 404 gradient text */}
      <h1
        className="fade-up fade-up-d1 text-[80px] sm:text-[120px] font-black leading-none tracking-tight mb-2"
        style={{
          fontFamily: "var(--font-display)",
          background: "linear-gradient(135deg, var(--cardamom-light), var(--turmeric-light))",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
        }}
      >
        404
      </h1>

      {/* Subtitle */}
      <h2
        className="fade-up fade-up-d2 text-xl sm:text-2xl font-bold text-[var(--text-primary)] mb-2"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Lost in the spice route?
      </h2>

      {/* Description */}
      <p className="fade-up fade-up-d3 text-sm text-[var(--text-muted)] max-w-md mb-10 leading-relaxed">
        This page doesn&apos;t exist or has been moved.
        <br className="hidden sm:block" />{" "}
        Here are some places you can go instead.
      </p>

      {/* Quick nav cards */}
      <div className="fade-up fade-up-d4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full max-w-lg">
        <Link
          href={`/${locale}/marketplace`}
          className="flex-1 flex items-center gap-3 px-5 py-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] hover:border-[var(--cardamom)]/40 hover:bg-[var(--bg-elevated)] transition-all duration-200 group"
        >
          <div className="w-10 h-10 rounded-xl bg-[var(--cardamom)]/15 flex items-center justify-center shrink-0 group-hover:bg-[var(--cardamom)]/25 transition-colors">
            <ShoppingBag size={18} className="text-[var(--cardamom-light)]" />
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Marketplace</div>
            <div className="text-[11px] text-[var(--text-muted)]">Browse fresh spices</div>
          </div>
        </Link>

        <Link
          href={`/${locale}`}
          className="flex-1 flex items-center gap-3 px-5 py-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] hover:border-[var(--primary)]/40 hover:bg-[var(--bg-elevated)] transition-all duration-200 group"
        >
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 flex items-center justify-center shrink-0 group-hover:bg-[var(--primary)]/25 transition-colors">
            <LayoutDashboard size={18} className="text-[var(--cardamom-light)]" />
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Dashboard</div>
            <div className="text-[11px] text-[var(--text-muted)]">Back to home</div>
          </div>
        </Link>

        <Link
          href={`/${locale}/messages/inbox`}
          className="flex-1 flex items-center gap-3 px-5 py-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-color)] hover:border-[var(--turmeric)]/40 hover:bg-[var(--bg-elevated)] transition-all duration-200 group"
        >
          <div className="w-10 h-10 rounded-xl bg-[var(--turmeric)]/15 flex items-center justify-center shrink-0 group-hover:bg-[var(--turmeric)]/25 transition-colors">
            <MessageSquare size={18} className="text-[var(--turmeric-light)]" />
          </div>
          <div className="text-left">
            <div className="text-sm font-semibold text-[var(--text-primary)]">Messages</div>
            <div className="text-[11px] text-[var(--text-muted)]">Check conversations</div>
          </div>
        </Link>
      </div>

      {/* Go back button */}
      <button
        onClick={() => router.back()}
        className="fade-up fade-up-d4 mt-6 text-sm text-[var(--text-muted)] hover:text-[var(--text-secondary)] transition-colors underline underline-offset-4 decoration-[var(--border-color)] hover:decoration-[var(--text-muted)]"
      >
        or go back
      </button>
    </div>
  );
}
