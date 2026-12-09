"use client";

import { ArrowLeft } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import { StatusScreen } from "@/components/ui/StatusScreen";
import { TransitionLink } from "@/components/navigation/TransitionLink";

interface NotFoundPageProps {
  /** Locale prefix, e.g. "/en". Pass undefined for the root (non-locale) page. */
  locale?: string;
}

export default function NotFoundPage({ locale }: NotFoundPageProps) {
  const homeHref = locale ? `/${locale}` : "/";

  return (
    <StatusScreen
      kind="not-found"
      title="Page not found"
      description="The page you're looking for doesn't exist, or it may have moved. Check the address or return home."
      primaryAction={
        <TransitionLink
          href={homeHref}
          className={buttonVariants({ size: "lg" })}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Go home
        </TransitionLink>
      }
    />
  );
}
