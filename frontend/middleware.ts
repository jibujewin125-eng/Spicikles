import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";

const defaultLocale = "en";

const i18nMiddleware = createMiddleware({
  locales: [defaultLocale],
  defaultLocale,
  localePrefix: "as-needed",
});

const protectedPaths = ["/admin", "/farmer", "/trader", "/dashboard", "/calculator", "/map", "/calendar", "/analytics", "/bids", "/portal", "/profile", "/messages"];

function getLocale(req: NextRequest): string {
  return defaultLocale;
}

export default function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Root-level pages were removed — redirect to locale-prefixed versions
  if (pathname === "/") {
    return NextResponse.redirect(new URL("/en", req.url));
  }
  const productMatch = pathname.match(/^\/product\/(.+)/);
  if (productMatch) {
    return NextResponse.redirect(new URL(`/en/product/${productMatch[1]}`, req.url));
  }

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

  // Apply i18n routing
  return i18nMiddleware(req);
}

export const config = {
  matcher: ["/((?!api|_next|_vercel|_static|.*\\..*).*)"],
};
