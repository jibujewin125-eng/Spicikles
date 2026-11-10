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
// toolbar). Kept in sync with site.webmanifest so both sources agree.
// Dark theme color matches the manifest theme_color; light theme matches the
// light canvas (#F8F7F4 from globals.css). ThemeProvider also syncs the
// meta tag dynamically on client-side theme switches.
export const viewport: Viewport = {
  themeColor: [
    { color: "#0B1220", media: "(prefers-color-scheme: dark)" },
    { color: "#F8F7F4", media: "(prefers-color-scheme: light)" },
  ],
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
