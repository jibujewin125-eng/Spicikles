/**
 * Sanitize a string for safe display in JSX.
 * Escapes HTML special characters to prevent XSS.
 *
 * Handles the case where input may already contain escaped entities
 * by first decoding them, then re-escaping consistently.
 */
import { resolveUploadUrl } from "./backend-origin";

export function sanitize(str: string | null | undefined): string {
  if (!str) return "";
  // Decode any already-encoded entities first, then re-encode consistently.
  // This prevents double-encoding like &amp;amp;
  const decoded = str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'");

  return decoded
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

/**
 * Sanitize and resolve a URL for safe display.
 * Relative upload paths are resolved against the configured backend origin;
 * absolute https and data URLs are passed through unchanged.
 */
export function sanitizeUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("https://")) return url;
  if (url.startsWith("data:")) return url;
  // A protocol-relative URL resolves to a different origin; never emit one.
  if (url.startsWith("//")) return "";
  if (url.startsWith("/")) return resolveUploadUrl(url) || "";
  return "";
}
