import type { ReactNode } from "react";
import { cn } from "@/components/ui/utils";

interface LegalProseProps {
  children: ReactNode;
  className?: string;
}

/**
 * Shared editorial reading surface for all legal documents.
 * Serif body (Source Serif 4), sans headings (Inter), comfortable
 * measure and rhythm. Pair with LegalHeader + LegalCallout.
 */
export function LegalProse({ children, className }: LegalProseProps) {
  return (
    <div className={cn("legal-prose prose prose-neutral dark:prose-invert max-w-none", className)}>
      {children}
    </div>
  );
}

interface LegalHeaderProps {
  eyebrow?: string;
  title: string;
  date?: string;
  intro?: ReactNode;
}

/**
 * Standard document header: eyebrow, title, effective date, intro.
 * Title uses the display serif at an editorial scale.
 */
export function LegalHeader({ eyebrow = "Legal", title, date, intro }: LegalHeaderProps) {
  return (
    <header className="mb-10 sm:mb-12">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary mb-4">
        {eyebrow}
      </p>
      <h1 className="font-display text-4xl sm:text-[2.75rem] font-semibold tracking-tight text-foreground leading-[1.1]">
        {title}
      </h1>
      {date && (
        <p className="mt-4 text-sm text-muted-foreground">{date}</p>
      )}
      {intro && (
        <p className="mt-6 font-serif text-lg leading-relaxed text-muted-foreground max-w-2xl">
          {intro}
        </p>
      )}
    </header>
  );
}

interface LegalCalloutProps {
  children: ReactNode;
  className?: string;
}

/**
 * Restrained callout for contact details and key notices.
 * Replaces ad-hoc `rounded-lg bg-muted p-4 font-medium` boxes.
 */
export function LegalCallout({ children, className }: LegalCalloutProps) {
  return (
    <div
      className={cn(
        "rounded-xl bg-muted/40 px-5 py-4",
        "font-sans text-[0.95rem] leading-relaxed text-foreground",
        className
      )}
    >
      {children}
    </div>
  );
}
