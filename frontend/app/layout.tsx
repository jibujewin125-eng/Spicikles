import type { Metadata, Viewport } from "next";
import { Fraunces, Inter, Source_Serif_4, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { getMessages } from "next-intl/server";
import { NextIntlClientProvider } from "next-intl";
import { ClientLayout } from "@/components/ClientLayout";
import { ThemeProvider } from "@/components/ThemeProvider";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  axes: ["SOFT", "WONK", "opsz"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-serif",
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  weight: ["400", "500", "600", "700"],
});

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Spicikles — Premium Spice Trading Platform",
  description: "Real-time commodity prices, profit analyser, and verified trader discovery for Kerala spice farmers and traders.",
  keywords: ["spice trading", "Kerala", "cardamom", "black pepper", "nutmeg", "turmeric", "commodity prices"],
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

// Window/browser UI theming (PWA title bar, Edge tab strip, mobile browser
// toolbar, and the Android status/navigation bars). Kept in sync with
// site.webmanifest so both sources agree.
//
// The colors are the app's own canvas tokens from globals.css, NOT a
// separate "PWA navy": `--bg-canvas` is #090909 in the dark theme and
// #f8f7f4 in the light theme. The old #0B1220 navy was a color that
// appears nowhere in the design system, so the Android status bar read as
// a blue band sitting on top of a near-black app. Matching the canvas
// makes the system bars seamless with the page and gives the gesture
// navigation bar the same near-black surface to sit on.
//
// ThemeProvider collapses these media-qualified tags into a single
// unconditional tag once the app knows its active theme, so the browser
// chrome follows an explicit light/dark choice rather than the OS scheme.
export const viewport: Viewport = {
  themeColor: [
    { color: "#090909", media: "(prefers-color-scheme: dark)" },
    { color: "#F8F7F4", media: "(prefers-color-scheme: light)" },
  ],
  // Required for env(safe-area-inset-bottom) to resolve to a non-zero
  // value on Android. Without it the layout viewport is inset to the safe
  // area and the bottom navigation bar sits under the system navigation
  // bar instead of above it.
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const messages = await getMessages();
  return (
    // data-scroll-behavior: globals.css sets scroll-behavior: smooth; this
    // attribute lets Next.js disable it during route transitions.
    <html lang="en" className="dark" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body className={`${fraunces.variable} ${inter.variable} ${sourceSerif.variable} ${jetbrainsMono.variable}`}>
        <ThemeProvider>
          <NextIntlClientProvider messages={messages}>
            <ClientLayout>{children}</ClientLayout>
          </NextIntlClientProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
