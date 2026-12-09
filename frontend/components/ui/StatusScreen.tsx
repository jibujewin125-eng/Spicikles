import type { ReactNode } from "react";
import {
  AlertTriangle,
  Download,
  Loader2,
  SearchX,
  Upload,
  WifiOff,
} from "lucide-react";

import { BrandLogo } from "./BrandLogo";
import { cn } from "./utils";
import { Progress } from "./progress";

export type StatusKind =
  | "offline"
  | "not-found"
  | "error"
  | "loading"
  | "uploading"
  | "downloading";

const DEFAULT_COPY: Record<StatusKind, { title: string; description: string }> = {
  offline: {
    title: "You're offline",
    description:
      "Check your connection, then try again. Anything already on this page is still here.",
  },
  "not-found": {
    title: "Page not found",
    description:
      "The page you're looking for doesn't exist, or it may have moved.",
  },
  error: {
    title: "Something went wrong",
    description:
      "This page didn't finish loading. Try again, or return to your dashboard.",
  },
  loading: {
    title: "Loading",
    description: "Getting this page ready.",
  },
  uploading: {
    title: "Uploading",
    description: "Your file is on its way. Keep this page open until it finishes.",
  },
  downloading: {
    title: "Preparing download",
    description: "We're getting your file ready. This should only take a moment.",
  },
};

const ICONS = {
  offline: WifiOff,
  "not-found": SearchX,
  error: AlertTriangle,
  loading: Loader2,
  uploading: Upload,
  downloading: Download,
} as const;

const ICON_TONE: Record<StatusKind, string> = {
  offline: "text-[var(--turmeric)]",
  "not-found": "text-muted-foreground",
  error: "text-destructive",
  loading: "text-brand-text",
  uploading: "text-brand-text",
  downloading: "text-brand-text",
};

const LIVE_KIND: Record<StatusKind, boolean> = {
  offline: false,
  "not-found": true,
  error: false,
  loading: true,
  uploading: true,
  downloading: true,
};

export interface StatusScreenProps {
  kind: StatusKind;
  title?: string;
  description?: string;
  /** Optional safe detail, such as a server error digest. Never a raw stack. */
  detail?: ReactNode;
  primaryAction?: ReactNode;
  secondaryAction?: ReactNode;
  /** 0–100. Omit when the operation has no measurable percentage. */
  progress?: number;
  progressLabel?: string;
  /** Override the progress bar visibility for success/error transfer states. */
  showProgress?: boolean;
  /** Render inside an existing card/panel instead of taking the viewport. */
  panel?: boolean;
  /** Full-page states show the real Spicikles lockup by default. */
  showBrand?: boolean;
  className?: string;
}

function StatusIcon({ kind }: { kind: StatusKind }) {
  const Icon = ICONS[kind];
  const spinning = kind === "loading";

  return (
    <div
      className="flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-card"
      aria-hidden="true"
    >
      <Icon
        className={cn("h-6 w-6", ICON_TONE[kind], spinning && "animate-spin")}
        strokeWidth={1.75}
      />
    </div>
  );
}

export function StatusScreen({
  kind,
  title,
  description,
  detail,
  primaryAction,
  secondaryAction,
  progress,
  progressLabel,
  showProgress: showProgressProp,
  panel = false,
  showBrand = true,
  className,
}: StatusScreenProps) {
  const copy = DEFAULT_COPY[kind];
  const heading = title ?? copy.title;
  const body = description ?? copy.description;
  const isLive = LIVE_KIND[kind];
  const showProgress =
    showProgressProp ??
    (kind === "loading" || kind === "uploading" || kind === "downloading");
  const progressCaption = progressLabel ?? (kind === "loading" ? "Loading" : undefined);
  const HeadingTag = panel ? "h2" : "h1";

  const content = (
    <div className="flex w-full max-w-md flex-col items-center text-center">
      <StatusIcon kind={kind} />

      <HeadingTag className="mt-5 font-display text-[1.75rem] font-semibold leading-tight text-foreground sm:text-3xl">
        {heading}
      </HeadingTag>

      <p className="mt-2 max-w-[46ch] text-sm leading-relaxed text-muted-foreground sm:text-base">
        {body}
      </p>

      {showProgress && (
        <div className="mt-6 w-full max-w-xs">
          <Progress
            value={kind === "loading" ? undefined : progress}
            indeterminate={kind === "loading" || progress === undefined}
            label={progressLabel ?? heading}
          />
          {progressCaption && progressCaption !== heading && (
            <p className="mt-2 text-xs text-muted-foreground">
              {progressCaption}
            </p>
          )}
        </div>
      )}

      {detail && (
        <div className="mt-4 max-w-full break-words text-xs text-muted-foreground">
          {detail}
        </div>
      )}

      {(primaryAction || secondaryAction) && (
        <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
          {primaryAction && (
            <div className="w-full sm:w-auto [&>*]:w-full sm:[&>*]:w-auto">
              {primaryAction}
            </div>
          )}
          {secondaryAction && (
            <div className="w-full sm:w-auto [&>*]:w-full sm:[&>*]:w-auto">
              {secondaryAction}
            </div>
          )}
        </div>
      )}
    </div>
  );

  if (panel) {
    return (
      <section
        role={isLive ? "status" : "alert"}
        aria-live={isLive ? "polite" : undefined}
        aria-atomic="true"
        className={cn(
          "flex w-full flex-col items-center rounded-xl border border-border bg-card px-5 py-8 text-foreground",
          className,
        )}
      >
        {content}
      </section>
    );
  }

  return (
    <main
      role={isLive ? "status" : "alert"}
      aria-live={isLive ? "polite" : undefined}
      aria-atomic="true"
      className={cn(
        "flex min-h-[100dvh] w-full flex-col bg-background text-foreground",
        className,
      )}
    >
      {showBrand && (
        <header className="flex w-full shrink-0 items-center px-5 pt-6 sm:px-8 sm:pt-8">
          <BrandLogo variant="full" size={30} />
        </header>
      )}
      <div
        className="flex flex-1 items-center justify-center px-5 pt-8 sm:px-8 sm:pt-10"
        style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom, 0px))" }}
      >
        {content}
      </div>
    </main>
  );
}
