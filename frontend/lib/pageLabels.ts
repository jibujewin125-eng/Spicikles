const UUID_PATTERN = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;

/**
 * Anything long and opaque is an identifier, not a word. Bid ids, expression
 * ids and public references must never reach the screen, even as a breadcrumb.
 */
const OPAQUE_ID_PATTERN = /^[0-9a-z_-]{16,}$/i;

/** A segment we are willing to humanise: short, lowercase, word-like. */
const HUMANISABLE_PATTERN = /^[a-z][a-z0-9]{0,23}(-[a-z0-9]+)*$/;

const ROUTE_LABELS: Record<string, string> = {
  about: "About",
  admin: "Administration",
  analytics: "Analytics",
  bids: "My bids",
  calendar: "Calendar",
  calculator: "Profit Analyzer",
  contact: "Contact",
  dashboard: "Dashboard",
  features: "Features",
  "find-farmers": "Find farmers",
  inbox: "Conversation",
  legal: "Trust Center",
  login: "Sign in",
  map: "Map",
  marketplace: "Marketplace",
  messages: "Messages",
  portal: "Trader portal",
  pricing: "Pricing",
  product: "Listing",
  profile: "Profile",
  register: "Create account",
  settings: "Settings",
  traders: "Trader",
};

export function isIdentifierSegment(segment: string): boolean {
  return UUID_PATTERN.test(segment) || OPAQUE_ID_PATTERN.test(segment);
}

function humanise(segment: string): string {
  if (!HUMANISABLE_PATTERN.test(segment)) return "";
  return segment
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * A human label for a pathname, safe to render anywhere.
 *
 * Dynamic segments (`/product/<id>`, `/messages/inbox/<expressionId>`) resolve
 * to the label of their route rather than to their own value, so no internal
 * identifier is ever displayed. Returns "" when nothing safe can be produced,
 * and callers should then render nothing.
 */
export function getPageLabel(pathname: string, locale?: string): string {
  const withoutLocale = locale && pathname.startsWith(`/${locale}`)
    ? pathname.slice(locale.length + 1) || "/"
    : pathname;

  const segments = withoutLocale.split("/").filter(Boolean);
  if (segments.length === 0) return "";

  const last = segments[segments.length - 1];

  if (isIdentifierSegment(last)) {
    const parent = segments.length > 1 ? segments[segments.length - 2] : "";
    return ROUTE_LABELS[parent] ?? humanise(parent);
  }

  return ROUTE_LABELS[last] ?? humanise(last);
}
