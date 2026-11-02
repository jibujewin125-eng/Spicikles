import { locales } from "@/i18n/routing";

export const landingRoutes = ["/", "/features", "/pricing", "/contact", "/about"];
export const authRoutes = ["/login", "/register"];

export function stripLocale(pathname: string): string {
  // The middleware serves the default locale without a prefix ("as-needed"),
  // so two-segment routes arrive as "/admin/support". Stripping any segment
  // that happens to be <=5 characters would unwrap them into "/support" —
  // only real locale segments count as a prefix.
  const segments = pathname.split("/");
  const isLocaleSegment = (locales as readonly string[]).includes(segments[1]);
  if (segments.length > 2 && isLocaleSegment) {
    return "/" + segments.slice(2).join("/");
  }
  return pathname;
}
