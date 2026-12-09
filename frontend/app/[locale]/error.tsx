"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { Home, RotateCcw } from "lucide-react";

import { Button, buttonVariants } from "@/components/ui/button";
import { StatusScreen } from "@/components/ui/StatusScreen";
import { TransitionLink } from "@/components/navigation/TransitionLink";

function getDigest(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const digest = (error as { digest?: unknown }).digest;
  return typeof digest === "string" && digest.length > 0 ? digest : undefined;
}

export default function LocaleError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const params = useParams<{ locale?: string }>();
  const locale = params?.locale ?? "en";
  const digest = getDigest(error);

  useEffect(() => {
    // Keep the raw error in the developer console; do not render stack traces
    // or server error messages in the UI.
    console.error(error);
  }, [error]);

  return (
    <StatusScreen
      kind="error"
      title="Something went wrong"
      description="This page didn't finish loading. Try again, or return home. If it keeps happening, share the reference below with support."
      detail={
        digest ? (
          <span>
            Reference: <span className="font-mono">{digest}</span>
          </span>
        ) : undefined
      }
      primaryAction={
        <Button type="button" size="lg" onClick={() => retry()}>
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Try again
        </Button>
      }
      secondaryAction={
        <TransitionLink
          href={`/${locale}`}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <Home className="h-4 w-4" aria-hidden="true" />
          Go home
        </TransitionLink>
      }
    />
  );
}
