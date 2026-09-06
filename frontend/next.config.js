const createNextIntlPlugin = require("next-intl/plugin");

const withNextIntl = createNextIntlPlugin("./i18n.ts");

const backendUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const wsUrl = backendUrl.replace("http", "ws");
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://tosvyitvlewkwzbueuqs.supabase.co";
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
  output: "standalone",
  devIndicators: false,
  // TOKEN_SYSTEM_REMOVED — env.NEXT_PUBLIC_RAZORPAY_KEY_ID removed.
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "tosvyitvlewkwzbueuqs.supabase.co",
      },
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
    ],
  },
  async rewrites() {
    const backend = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    return [
      {
        source: "/uploads/:path*",
        destination: `${backend}/uploads/:path*`,
      },
      {
        source: "/images/:path*",
        destination: `${backend}/images/:path*`,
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

module.exports = withNextIntl(nextConfig);
