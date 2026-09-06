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
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return decoded.role || null;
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
