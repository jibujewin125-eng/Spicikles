'use client';

/**
 * Floating help & support widget.
 *
 * Mounted once, globally, by ClientLayout. It exists for the worst moment of a
 * session: the page where something broke is often the page the user is stuck
 * on, and users who cannot sign in at all need it *before* they can reach any
 * account-bound surface. So it renders on every public, landing, auth and app
 * page, hides only in the admin console (operators help; they don't ask), and
 * works entirely anonymously.
 *
 * Two reply channels, chosen by what the user can prove:
 *   * email — replies land in the inbox they typed;
 *   * in-widget — if their account has two-factor authentication, they can come
 *     back here, enter a live authenticator code, and read the reply in place.
 * The submit response deliberately does not say which channel applies (that
 * would let an attacker probe whether an account exists or has 2FA); the copy
 * simply explains both and the unlock step fails generically.
 *
 * Positioning: above the mobile bottom navigation (they share that corner),
 * below the map's bottom sheet, reusing AppShell's locale-prefix parsing to
 * decide visibility.
 */

import * as React from "react";
import { usePathname } from "next/navigation";
import { locales } from "@/i18n";
import {
  CheckCircle2,
  KeyRound,
  LifeBuoy,
  Loader2,
  Lock,
  MessageSquare,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";

import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

type Topic = "cannot_sign_in" | "lost_data" | "two_factor_problem" | "listing_or_trade_problem" | "other";
type TicketStatus = "open" | "answered" | "closed";

interface WidgetReply {
  id: string;
  body: string;
  created_at: string;
  email_sent: boolean;
}

interface WidgetThread {
  id: string;
  topic: Topic;
  message: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  replies: WidgetReply[];
}

type View = "form" | "sent" | "unlock" | "threads";

/* ------------------------------------------------------------------ */
/* Copy                                                                */
/* ------------------------------------------------------------------ */

const TOPIC_CHIPS: { topic: Exclude<Topic, "other">; label: string }[] = [
  { topic: "cannot_sign_in", label: "I can't sign in to my account" },
  { topic: "lost_data", label: "I lost my app data" },
  { topic: "two_factor_problem", label: "My 2FA / recovery code isn't working" },
  { topic: "listing_or_trade_problem", label: "Problem with a listing or trade" },
];

const STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Admin will reply",
  answered: "Admin replied",
  closed: "Seen — closed",
};

const STATUS_CLASS: Record<TicketStatus, string> = {
  open: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  answered: "bg-green-500/15 text-green-600 dark:text-green-400",
  closed: "bg-muted text-muted-foreground",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_MAX = 2000;

function topicLabel(value: Topic): string {
  const chip = TOPIC_CHIPS.find((c) => c.topic === value);
  return chip?.label ?? "Something else";
}

function formatWhen(iso: string): string {
  try {
    const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.round(hours / 24)}d ago`;
  } catch {
    return "";
  }
}

/* ------------------------------------------------------------------ */
/* Visibility plumbing (mirrors AppShell's route parsing)              */
/* ------------------------------------------------------------------ */

const landingRoutes = ["/", "/features", "/pricing", "/contact", "/about"];
const authRoutes = ["/login", "/register"];

function stripLocale(pathname: string): string {
  // The middleware serves the default locale without a prefix ("as-needed"),
  // so two-segment routes arrive as "/admin/support" — stripping any segment
  // that happens to be 5 characters would unwrap them into "/support" and
  // show the launcher inside the admin console. Only real locale segments
  // count as a prefix.
  const segments = pathname.split("/");
  const isLocaleSegment = (locales as readonly string[]).includes(segments[1]);
  if (segments.length > 2 && isLocaleSegment) {
    return "/" + segments.slice(2).join("/");
  }
  return pathname;
}

function useWidgetVisibility(pathname: string | null): { hidden: boolean; aboveMobileNav: boolean } {
  return React.useMemo(() => {
    if (!pathname) return { hidden: true, aboveMobileNav: false };
    const path = stripLocale(pathname);
    const hidden = path === "/admin" || path.startsWith("/admin/");
    const isLanding = landingRoutes.includes(path);
    const isAuth = authRoutes.includes(path);
    // AppShell renders BottomNav below lg on everything that is not landing
    // or auth; the launcher must share that corner without covering it.
    return { hidden, aboveMobileNav: !hidden && !isLanding && !isAuth };
  }, [pathname]);
}

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export function HelpWidget() {
  const pathname = usePathname();
  const { hidden, aboveMobileNav } = useWidgetVisibility(pathname);
  const { user } = useAuth();
  const userEmail = user?.email ?? null;

  const [open, setOpen] = React.useState(false);
  const [view, setView] = React.useState<View>("form");

  // Form state.
  const [topic, setTopic] = React.useState<Topic | null>(null);
  const [message, setMessage] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  // Unlock state.
  const [code, setCode] = React.useState("");
  const [verifying, setVerifying] = React.useState(false);
  const [loadingThreads, setLoadingThreads] = React.useState(false);

  const [threads, setThreads] = React.useState<WidgetThread[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [lastEmail, setLastEmail] = React.useState("");

  const containerRef = React.useRef<HTMLDivElement>(null);

  // Prefill the contact address from a signed-in session. Adjusting during
  // render (not in an effect) keeps the cascade lint rule and React both happy:
  // a value the user typed is never overwritten.
  const [seenUserEmail, setSeenUserEmail] = React.useState<string | null>(null);
  if (userEmail !== seenUserEmail) {
    setSeenUserEmail(userEmail);
    if (userEmail && !EMAIL_RE.test(email)) {
      setEmail(userEmail);
    }
  }

  // Escape closes; a tap outside closes. Both are polite in a widget that
  // shares the corner with real page content.
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  if (hidden) return null;

  const emailValid = EMAIL_RE.test(email.trim());
  const messageValid = message.trim().length >= 3;
  const codeValid = /^\d{6,8}$/.test(code.trim());
  const gotoBack = () => {
    // "Back" from the unlock step means: the success screen when a message
    // was already filed, the fresh form otherwise.
    setView(lastEmail ? "sent" : "form");
    setError(null);
  };

  const submit = async () => {
    if (!emailValid || !messageValid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.post<{ status: string; ticket_id: string }>("/help/submit", {
        topic: topic ?? "other",
        message: message.trim(),
        email: email.trim(),
      });
      setLastEmail(email.trim());
      setMessage("");
      setTopic(null);
      setView("sent");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the message. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const unlock = async () => {
    if (!emailValid || !codeValid || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      const res = await api.post<{ tickets: WidgetThread[]; account_name: string | null }>(
        "/help/threads/unlock",
        { email: email.trim(), code: code.trim() },
      );
      setThreads(res.tickets);
      setLastEmail(email.trim());
      setCode("");
      setView("threads");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unlock the thread. Please try again.");
    } finally {
      setVerifying(false);
    }
  };

  const loadSessionThreads = async () => {
    if (loadingThreads) return;
    setLoadingThreads(true);
    setError(null);
    try {
      const res = await api.get<{ tickets: WidgetThread[]; email: string }>("/help/threads");
      setThreads(res.tickets);
      if (res.email) setLastEmail(res.email);
      setView("threads");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your threads. Please try again.");
    } finally {
      setLoadingThreads(false);
    }
  };

  /** Re-check what is on screen after new admin work was doing its rounds.
      A signed-in user re-reads with the session; an anonymous user needs a
      fresh proof, so this returns to the unlock step. */
  const checkAgain = async () => {
    if (user) {
      await loadSessionThreads();
      return;
    }
    setView("unlock");
    setError(null);
  };

  const bottomClass = aboveMobileNav
    ? "bottom-[calc(env(safe-area-inset-bottom,0px)+5rem)] lg:bottom-6"
    : "bottom-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] lg:bottom-6";

  return (
    <div
      ref={containerRef}
      className={cn("fixed right-4 z-[1800] flex flex-col items-end gap-3 lg:right-6", bottomClass)}
    >
      {/* Panel — anchored above the launcher, growing upward. Inner views are
          keyed so the rise replays on the transitions that matter (most of
          all, form → sent). */}
      {open && (
        <div
          role="dialog"
          aria-label="Help and support"
          className="flex max-h-[min(80vh,38rem)] w-[min(22rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3 border-b border-border/70 px-4 pb-3 pt-4">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <LifeBuoy className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight">Help &amp; support</p>
                <p className="text-[11px] leading-tight text-muted-foreground">
                  Message the Spicikles admins
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help"
              className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>

          {error && (
            <p className="mx-4 mt-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            {view === "form" && (
              <form
                key="view-form"
                className="help-widget-rise flex flex-col gap-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit();
                }}
              >
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                  {TOPIC_CHIPS.map((chip) => {
                    const active = topic === chip.topic;
                    return (
                      <button
                        key={chip.topic}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setTopic(active ? null : chip.topic)}
                        className={cn(
                          "flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11px] font-medium leading-tight transition-colors",
                          active
                            ? "border-primary/50 bg-primary/10 text-foreground"
                            : "border-border text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                        )}
                      >
                        <MessageSquare
                          className={cn("h-3.5 w-3.5 shrink-0", active && "text-primary")}
                          aria-hidden
                        />
                        {chip.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="help-message" className="text-xs text-muted-foreground">
                    What went wrong?
                  </Label>
                  <Textarea
                    id="help-message"
                    value={message}
                    onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
                    rows={4}
                    maxLength={MESSAGE_MAX}
                    placeholder="Describe what happened so admins can help…"
                    className="resize-none bg-muted/30 text-sm"
                  />
                  {message.length > 1700 && (
                    <p className="self-end text-[10px] text-muted-foreground">
                      {MESSAGE_MAX - message.length} characters left
                    </p>
                  )}
                </div>

                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="help-email" className="text-xs text-muted-foreground">
                    Your email — the reply arrives here
                  </Label>
                  <Input
                    id="help-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="bg-muted/30 text-sm"
                  />
                </div>

                <Button type="submit" disabled={!emailValid || !messageValid} loading={submitting} className="w-full">
                  <Send className="h-3.5 w-3.5" aria-hidden />
                  {submitting ? "Sending…" : "Send message"}
                </Button>

                {user && (
                  <Button type="button" variant="ghost" size="sm" onClick={() => void loadSessionThreads()}>
                    {loadingThreads ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Loading…
                      </>
                    ) : (
                      "View my support threads"
                    )}
                  </Button>
                )}
              </form>
            )}

            {view === "sent" && (
              <div key="view-sent" className="help-widget-rise flex flex-col items-start gap-3 py-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-green-500" aria-hidden />
                  <p className="text-sm font-semibold">Message forwarded successfully</p>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  You&apos;ll receive a message in{" "}
                  <span className="font-medium text-foreground">{lastEmail || email.trim()}</span> soon.
                  The admins will review and reply to it.
                </p>
                <p className="rounded-lg bg-muted/50 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-text-bottom text-primary" aria-hidden />
                  If your account has two-factor authentication, you can also read the reply
                  right here — verify with your 6-digit authenticator code.
                </p>
                <div className="flex w-full flex-col gap-2 pt-1">
                  <Button variant="outline" size="sm" className="w-full" onClick={() => { setView("unlock"); setError(null); }}>
                    <KeyRound className="h-3.5 w-3.5" aria-hidden />
                    Check for a reply
                  </Button>
                  <Button variant="ghost" size="sm" className="w-full" onClick={() => setOpen(false)}>
                    Done
                  </Button>
                </div>
              </div>
            )}

            {view === "unlock" && (
              <div key="view-unlock" className="help-widget-rise flex flex-col gap-3 py-2">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 text-primary" aria-hidden />
                  <p className="text-sm font-semibold">Unlock your replies</p>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Enter the email you messaged and a live 6-digit code from your
                  authenticator app. Replies sent by email are unaffected — this only
                  opens the copy kept here.
                </p>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="help-unlock-email" className="text-xs text-muted-foreground">
                    Email
                  </Label>
                  <Input
                    id="help-unlock-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="bg-muted/30 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="help-unlock-code" className="text-xs text-muted-foreground">
                    Authenticator code
                  </Label>
                  <Input
                    id="help-unlock-code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
                    placeholder="000000"
                    className="bg-muted/30 text-center font-mono text-sm tracking-[0.35em]"
                  />
                </div>
                <Button disabled={!emailValid || !codeValid} loading={verifying} className="w-full" onClick={() => void unlock()}>
                  {verifying ? "Verifying…" : "Unlock replies"}
                </Button>
                <Button variant="ghost" size="sm" className="w-full" onClick={gotoBack}>
                  Back
                </Button>
              </div>
            )}

            {view === "threads" && (
              <div key="view-threads" className="help-widget-rise flex flex-col gap-3 py-1">
                {(!threads || threads.length === 0) && (
                  <p className="py-4 text-center text-xs text-muted-foreground">
                    No replies yet. Admins usually answer within a day — check
                    again shortly, or watch your email inbox.
                  </p>
                )}
                {threads?.map((t) => (
                  <article key={t.id} className="rounded-xl border border-border/70 bg-background/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold leading-tight">{topicLabel(t.topic)}</h3>
                      <span
                        className={cn(
                          "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium",
                          STATUS_CLASS[t.status],
                        )}
                      >
                        {STATUS_LABEL[t.status]}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[10px] text-muted-foreground">{formatWhen(t.created_at)}</p>
                    <p className="mt-2 whitespace-pre-wrap text-xs text-foreground/90">{t.message}</p>
                    {t.replies.map((r) => (
                      <div key={r.id} className="mt-2 rounded-lg bg-primary/5 px-2.5 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-primary">
                            Support
                          </span>
                          {r.email_sent && <span className="text-[10px] text-muted-foreground">also sent by email</span>}
                        </div>
                        <p className="mt-1 whitespace-pre-wrap text-xs text-foreground/90">{r.body}</p>
                      </div>
                    ))}
                  </article>
                ))}
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" className="flex-1" onClick={() => void checkAgain()}>
                    Check again
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={() => {
                      setView("form");
                      setError(null);
                    }}
                  >
                    New message
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Launcher */}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={open ? "Close help" : "Get help"}
        className={cn(
          "flex h-12 w-12 items-center justify-center rounded-full border border-border/60 bg-card text-primary shadow-[0_8px_30px_-6px_rgba(0,0,0,0.35)] transition-all duration-200",
          "hover:scale-105 hover:border-primary/40 hover:shadow-[0_10px_36px_-6px_rgba(0,0,0,0.45)] active:scale-95",
          open && "scale-105 border-primary/40",
        )}
      >
        {open ? <X className="h-5 w-5" aria-hidden /> : <LifeBuoy className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  );
}
