"use client";

/**
 * Rate the app.
 *
 * One review per account, editable on revisit: submitting is an upsert, so the
 * second submission replaces the first rather than accumulating. A user only
 * ever sees their own row — there is deliberately no public wall of ratings;
 * results reach the Spicikles team through the console.
 *
 * Rendered both from Settings → "Rate the app" and (for backward compatibility)
 * from the legacy /reviews route.
 */

import { useEffect, useState } from "react"
import { useAuth } from "@/lib/auth"
import { api } from "@/lib/api"
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { CheckCircle2, Loader2, Star } from "lucide-react"
import { cn } from "@/lib/utils"
import { useSettingsDraft } from "./useSettingsDraft"

const COMMENT_LIMIT = 1000

/** Index 0 stays empty so the label can be looked up by rating directly. */
const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very good",
  5: "Excellent",
}

interface ReviewData {
  id: string
  overall_rating: number
  comment: string | null
  created_at: string
  updated_at: string
}

interface RatingDraftData {
  rating: number
  comment: string
}

const INITIAL_DRAFT: RatingDraftData = { rating: 0, comment: "" }

export function RatingSettings() {
  const { user, loading } = useAuth()
  const { replace } = useNavigationRouter()

  const [pageLoading, setPageLoading] = useState(true)
  const [existing, setExisting] = useState<ReviewData | null>(null)
  const [rating, setRating] = useState(0)
  const [hovered, setHovered] = useState(0)
  const [comment, setComment] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { saveDraft, clearDraft } = useSettingsDraft<RatingDraftData>({
    sectionKey: "ratings",
    initialData: INITIAL_DRAFT,
    onDataChange: (data) => {
      setRating(data.rating)
      setComment(data.comment)
    },
  })

  useEffect(() => {
    if (!loading && !user) {
      replace("/")
    }
  }, [loading, replace, user])

  useEffect(() => {
    if (!user) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await api.get<{ review: ReviewData | null }>("/reviews/me")
        if (cancelled) return
        if (res.review) {
          setExisting(res.review)
          setRating(res.review.overall_rating)
          setComment(res.review.comment ?? "")
        }
      } catch {
        // A failed read never blocks the form: submitting (or a later retry)
        // will surface a real problem if there is one.
      } finally {
        if (!cancelled) setPageLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  // Save draft on changes
  useEffect(() => {
    saveDraft({ rating, comment })
  }, [rating, comment, saveDraft])

  const active = hovered || rating
  const canSave = rating >= 1 && !submitting

  async function submit() {
    if (!canSave) return
    setSubmitting(true)
    setError(null)
    setSaved(false)
    try {
      const res = await api.post<{ created: boolean; review: ReviewData }>("/reviews", {
        overall_rating: rating,
        comment: comment.trim() ? comment.trim() : null,
      })
      setExisting(res.review)
      setRating(res.review.overall_rating)
      setComment(res.review.comment ?? "")
      clearDraft()
      setSaved(true)
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Could not save your rating. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  if (loading || pageLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="space-y-4 animate-pulse w-full max-w-xl">
          <div className="h-8 bg-muted rounded w-1/2 mx-auto" />
          <div className="h-40 bg-muted rounded" />
        </div>
      </div>
    )
  }

  if (!user) return null

  return (
    <div className="max-w-2xl mx-auto space-y-6 py-8 px-4">
      <header className="space-y-1 text-center">
        <h1 className="font-display text-2xl font-semibold tracking-tight flex items-center justify-center gap-2">
          <Star className="size-6 text-[var(--cardamom)]" aria-hidden="true" />
          Rate the app
        </h1>
        <p className="text-sm text-muted-foreground">
          How does Spicikles feel to you — the marketplace, the rates, the tools? Your rating goes
          straight to the team and can be updated any time.
        </p>
      </header>

      <Card>
        <CardContent className="pt-6 space-y-6">
          <fieldset>
            <legend className="sr-only">Overall rating</legend>
            <div
              className="flex justify-center gap-1.5"
              onMouseLeave={() => setHovered(0)}
            >
              {[1, 2, 3, 4, 5].map((n) => {
                const filled = n <= active
                return (
                  <button
                    key={n}
                    type="button"
                    aria-label={`Rate ${n} star${n === 1 ? "" : "s"}`}
                    aria-pressed={rating === n}
                    onMouseEnter={() => setHovered(n)}
                    onFocus={() => setHovered(n)}
                    onBlur={() => setHovered(0)}
                    onClick={() => {
                      setRating(n)
                      setSaved(false)
                    }}
                    className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-[3px] rounded-md transition-transform duration-150 active:scale-90"
                  >
                    <Star
                      size={34}
                      aria-hidden="true"
                      className={cn(
                        "transition-colors duration-150",
                        filled
                          ? "fill-[var(--cardamom)] text-[var(--cardamom)]"
                          : "text-muted-foreground/60 hover:text-[var(--cardamom-light)]",
                      )}
                    />
                  </button>
                )
              })}
            </div>
            <div
              className="text-center text-sm font-medium text-muted-foreground mt-2 min-h-5"
              aria-live="polite"
            >
              {active ? RATING_LABELS[active] : "Tap a star"}
            </div>
          </fieldset>

          <div className="space-y-2">
            <label htmlFor="review-comment" className="text-sm font-medium text-foreground block">
              Anything you want to tell us? <span className="text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="review-comment"
              value={comment}
              onChange={(e) => setComment(e.target.value.slice(0, COMMENT_LIMIT))}
              maxLength={COMMENT_LIMIT}
              rows={4}
              placeholder="What works well, what frustrates you, what you'd want next…"
              className="resize-none"
            />
            <div className="text-right text-xs text-muted-foreground">
              {comment.length}/{COMMENT_LIMIT}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {error}
            </div>
          )}

          {saved && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-md border border-[var(--cardamom)]/30 bg-[var(--cardamom)]/10 px-3 py-2 text-sm text-[var(--cardamom)]"
            >
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              <span>Thank you — your rating is saved. You can update it any time.</span>
            </div>
          )}

          <div className="flex flex-col items-center gap-2">
            <Button
              onClick={submit}
              disabled={!canSave}
              className="w-full sm:w-auto min-w-48"
              aria-label={existing ? "Update review" : "Submit rating"}
            >
              {submitting && <Loader2 className="animate-spin" aria-hidden="true" />}
              {existing ? "Update review" : "Submit rating"}
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              {existing
                ? "One review per account — updating replaces your saved rating."
                : "One review per account — you can come back and update it any time."}{" "}
              Visible only to the Spicikles team.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}