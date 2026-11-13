import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import createNextIntlPlugin from "next-intl/plugin";

import { PRODUCTION_BACKEND_URL, toWebSocketUrl } from "./lib/backend-origin.js";

// ── Environment resolution (must run before any NEXT_PUBLIC_* read) ──────
//
// This module is evaluated at import time, BEFORE the bundler's `config()`
// hook loads the .env files into process.env. Anything read at module scope
// therefore saw an undefined environment and silently fell back to the
// default below — while the same variable read INSIDE a function (see
// `rewrites()`) resolved correctly, because by then the bundler had
// populated process.env.
//
// That split produced a deployed Content-Security-Policy whose connect-src
// allowed the development origin instead of the real backend origin. The
// browser then refused the Socket.IO connection to the backend with a CSP
// violation, even though the API rewrite pointed at the right host.
//
// Load the env files here, in the bundler's own precedence order:
//   process.env > .env.<mode>.local > .env.local > .env.<mode> > .env
// process.loadEnvFile never overwrites an existing variable, so the
// highest-precedence file is loaded first and wins. A real environment
// variable (CI, Workers Builds) is already present and is never clobbered.
const configDir = dirname(fileURLToPath(import.meta.url));
const isDev =
  process.env.NODE_ENV === "development" ||
  process.argv.some((arg) => arg === "dev" || arg === "--mode=development");
const envMode = isDev ? "development" : "production";
for (const file of [`.env.${envMode}.local`, ".env.local", `.env.${envMode}`, ".env"]) {
  const filePath = resolve(configDir, file);
  if (!existsSync(filePath)) continue;
  try {
    process.loadEnvFile(filePath);
  } catch {
    // A malformed env file must not take the whole build down.
  }
}

// next-intl v4 convention: request config lives at i18n/request.ts.
// The previous frontend/i18n.ts was removed during the vinext migration.
const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

// The backend origin. This is the single source both the CSP and the /api
// rewrite read, so the two can never disagree.
//
// The default is the PRODUCTION backend, not a development address. A
// build that runs with no environment at all — a CI runner, where the
// git-ignored .env files do not exist — would otherwise bake a development
// origin into the Worker. The Cloudflare edge refuses a request aimed at
// such an address (Error 1003, "direct IP access not allowed"), so every
// /api/* call would answer 403. Local development is unaffected:
// .env.local supplies the development origin there.
//
// The value itself lives in lib/backend-origin.js, which the browser-side
// socket client and the build-time guard read as well, so no copy of the
// address can drift.
const DEFAULT_BACKEND_URL = PRODUCTION_BACKEND_URL;

const backendUrl = process.env.NEXT_PUBLIC_API_URL || DEFAULT_BACKEND_URL;
const wsUrl = toWebSocketUrl(backendUrl);
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://awnxuozplkeiwbcwstsc.supabase.co";
const supabaseWs = supabaseHost.replace("https", "wss");

const csp = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-eval' 'unsafe-inline'`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob: https:`,
  `font-src 'self' data: https://fonts.gstatic.com`,
  `connect-src 'self' ${backendUrl} ${wsUrl} ${supabaseHost} ${supabaseWs}`,
  `frame-ancestors 'none'`,
  `form-action 'self'`,
  `base-uri 'self'`,
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Docker builds need the standalone server bundle (`node server.js` runner,
  // see frontend/Dockerfile). It must stay OFF everywhere else: vinext emits
  // dist/standalone itself, and when the plain `next build` also produced
  // .next/standalone it broke the Cloudflare Worker build finalize step.
  // The Dockerfile sets DOCKER_BUILD=1; CI (needs docker-build job) inherits
  // it only inside the image, so `next build`/vinext behavior is unchanged.
  ...(process.env.DOCKER_BUILD === "1" ? { output: "standalone" } : {}),
  devIndicators: false,
  // TOKEN_SYSTEM_REMOVED — env.NEXT_PUBLIC_RAZORPAY_KEY_ID removed.
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "awnxuozplkeiwbcwstsc.supabase.co",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
  async rewrites() {
    const backend = process.env.NEXT_PUBLIC_API_URL || DEFAULT_BACKEND_URL;
    return [
      {
        source: "/uploads/:path*",
        destination: `${backend}/uploads/:path*`,
      },
      {
        source: "/api/:path*",
        destination: `${backend}/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/((?!_next/static).*)",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
