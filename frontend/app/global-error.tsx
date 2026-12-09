"use client";

import "./globals.css";

import { useEffect, type CSSProperties } from "react";
import Link from "next/link";
import { Home, RotateCcw } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { StatusScreen } from "@/components/ui/StatusScreen";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // global-error replaces the root layout, so it must provide its own document,
  // theme, and font fallbacks. The app is dark-first; keep the same canvas here.
  return (
    <html
      lang="en"
      className="dark"
      suppressHydrationWarning
      style={
        {
          "--font-display": '"Fraunces", Georgia, serif',
          "--font-body": '"Inter", "Helvetica Neue", Arial, sans-serif',
          "--font-mono": '"JetBrains Mono", ui-monospace, monospace',
        } as CSSProperties
      }
    >
      <head>
        <title>Something went wrong — Spicikles</title>
      </head>
      <body>
        <StatusScreen
          kind="error"
          title="Something went wrong"
          description="The app couldn't finish loading. Try again, or return home. If it keeps happening, reload the page in a moment."
          primaryAction={
            <Button type="button" size="lg" onClick={() => retry()}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try again
            </Button>
          }
          secondaryAction={
            <Link href="/" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Home className="h-4 w-4" aria-hidden="true" />
              Go home
            </Link>
          }
        />
      </body>
    </html>
  );
}
