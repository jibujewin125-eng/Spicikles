export function sanitize(str: string | null | undefined): string {
  if (!str) return "";
  // Strip HTML tags to prevent XSS
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

export function sanitizeUrl(url: string | null | undefined): string {
  if (!url) return "";
  if (url.startsWith("https://")) return url;
  if (url.startsWith("data:")) return url;
  if (url.startsWith("/")) return url;
  return "";
}