"use client";

/**
 * Backward-compatible route: "Rate the app" now lives in Settings.
 * Render the shared RatingSettings component here so existing links /
 * bookmarks to /reviews keep working.
 */
import { RatingSettings } from "@/components/settings/RatingSettings"

export default function ReviewsPage() {
  return <RatingSettings />
}
