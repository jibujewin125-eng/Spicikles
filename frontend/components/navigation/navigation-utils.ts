const DEFAULT_LOCALE_PREFIX = "/en";
const PLACEHOLDER_ORIGIN = "https://spicikles.local";

type HrefValue = string | { pathname?: string | null };

export function getPathnameFromHref(href: HrefValue): string | null {
  const value = typeof href === "string" ? href : href.pathname;

  if (
    !value ||
    value.startsWith("#") ||
    value.startsWith("//") ||
    /^(mailto|tel|javascript):/i.test(value)
  ) {
    return null;
  }

  if (/^[a-z][a-z\d+.-]*:/i.test(value) && !value.startsWith("/")) {
    return null;
  }

  try {
    const base = typeof window === "undefined" ? PLACEHOLDER_ORIGIN : window.location.origin;
    const url = new URL(value, base);

    if (/^https?:\/\//i.test(value) && url.origin !== base) {
      return null;
    }

    return url.pathname;
  } catch {
    return null;
  }
}

export function normalizePathname(pathname: string): string {
  const withoutQuery = pathname.split(/[?#]/, 1)[0] || "/";
  const withoutDefaultLocale =
    withoutQuery === DEFAULT_LOCALE_PREFIX
      ? "/"
      : withoutQuery.startsWith(`${DEFAULT_LOCALE_PREFIX}/`)
        ? withoutQuery.slice(DEFAULT_LOCALE_PREFIX.length)
        : withoutQuery;

  if (withoutDefaultLocale === "/") {
    return "/";
  }

  return withoutDefaultLocale.replace(/\/+$/, "") || "/";
}
