/**
 * The production backend origin — the single source of truth.
 *
 * This module is the ONE place in the repository that names the deployed
 * FastAPI backend. Everything that has to agree reads it:
 *
 *   - frontend/next.config.mjs  → the /api and /uploads rewrites and the
 *                                  Content-Security-Policy connect-src list
 *   - frontend/lib/socket.ts     → the browser's absolute Socket.IO origin
 *   - frontend/wrangler.json    → the Worker runtime var
 *   - frontend/cloudflare.config.ts → the typed-config runtime var
 *   - frontend/scripts/assert-build-origin.mjs → the build-time guard
 *
 * Why it is a module and not an environment variable: vinext/rolldown
 * statically inlines `process.env.NEXT_PUBLIC_*` at BUILD time, so the
 * value that reaches the published bundle is whichever of these won:
 *
 *   1. a real environment variable (CI / Workers Builds)
 *   2. .env.production.local      (git-ignored, per machine)
 *   3. .env.local                 (git-ignored, per machine)
 *   4. .env.production, .env      (git-ignored, per machine)
 *   5. this constant
 *
 * Steps 2-4 do not exist on a CI runner and cannot be relied on, so step 5
 * has to be the PRODUCTION origin. When it was a development address, a
 * build without any env file published a Worker whose /api rewrite pointed
 * at a loopback address; the Cloudflare edge refuses such a request with
 * Error 1003 ("direct IP access not allowed") and every API call answered
 * 403 while the page shell loaded normally.
 *
 * A developer who wants a different backend sets NEXT_PUBLIC_API_URL in
 * .env.local, which takes precedence over this constant. Production builds
 * are asserted against this value by scripts/assert-build-origin.mjs.
 */

/**
 * The deployed FastAPI backend.
 *
 * @type {string}
 */
export const PRODUCTION_BACKEND_URL = "https://spicikles.onrender.com";

/**
 * The WebSocket form of a backend origin.
 *
 * @param {string} url
 * @returns {string}
 */
export function toWebSocketUrl(url) {
  return url.replace(/^http/, "ws");
}

/**
 * Resolve a relative upload path (e.g., "/uploads/avatars/user.jpg") to an
 * absolute URL on the backend origin.
 *
 * The backend serves uploads at "/uploads/..." on its own origin. The
 * frontend is on a different origin (Cloudflare Workers), so relative paths
 * would resolve to the frontend origin and 404. This function prepends the
 * configured backend origin, falling back to the production constant in CI.
 *
 * @param {string | null | undefined} path - Relative upload path like "/uploads/avatars/x.jpg"
 * @returns {string} Absolute URL, or an empty string if input is falsy
 */
export function resolveUploadUrl(path) {
  if (!path) return "";
  // Already absolute (shouldn't happen, but handle gracefully)
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  // Ensure path starts with /
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const configured = process.env.NEXT_PUBLIC_API_URL;
  const origin = (configured || PRODUCTION_BACKEND_URL).replace(/\/$/, "");
  return `${origin}${normalized}`;
}