import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

const defaultLocale = "en";

const i18nMiddleware = createMiddleware({
  locales: [defaultLocale],
  defaultLocale,
  localePrefix: "as-needed",
});

const protectedPaths = ["/admin", "/farmer", "/trader", "/dashboard", "/calculator", "/map", "/calendar", "/analytics", "/bids", "/portal", "/profile", "/messages", "/settings"];

function decodeRoleFromToken(token: string): string | null {
  // F-28: UX-only hint for landing-page routing. The payload is base64-decoded
  // WITHOUT signature or expiry verification, so it MUST NEVER gate data —
  // every protected route re-validates the session server-side via /auth/me
  // and get_current_user. Returns null on any malformed input.
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const payload = parts[1];
    if (!payload) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof decoded !== "object" || decoded === null) return null;
    // Expiry is checked opportunistically so an expired token does not cause
    // a misleading role-based redirect; absence of exp means "unknown", not valid.
    if (typeof decoded.exp === "number" && decoded.exp * 1000 < Date.now()) return null;
    return typeof decoded.role === "string" ? decoded.role : null;
  } catch {
    return null;
  }
}

function getLocale(req: NextRequest): string {
  return defaultLocale;
}

export default function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Check if path requires authentication (handle both /en/ and bare paths)
  const pathWithoutLocale = pathname.startsWith("/en/")
    ? "/" + pathname.split("/").slice(2).join("/")
    : pathname;
  const isProtected = protectedPaths.some(p => pathWithoutLocale === p || pathWithoutLocale.startsWith(p + "/"));
  if (isProtected) {
    const accessToken = req.cookies.get("access_token");
    if (!accessToken) {
      const locale = getLocale(req);
      const loginUrl = new URL(`/${locale}/login`, req.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Redirect authenticated users away from landing page to their dashboard
  if (pathWithoutLocale === "/") {
    const accessToken = req.cookies.get("access_token");
    if (accessToken) {
      const role = decodeRoleFromToken(accessToken.value);
      if (role) {
        const dashboardPath = role === "trader" ? "/portal" : role === "admin" ? "/admin" : "/dashboard";
        return NextResponse.redirect(new URL(`/${defaultLocale}${dashboardPath}`, req.url));
      }
    }
  }

  // Apply i18n routing
  return i18nMiddleware(req);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|_static|legal|.*\\..*).*)"],
};
