import type { Role } from "@/lib/auth";

/** Display label for a user role. Returns "" for unknown roles (never invent one). */
export function roleLabel(role: Role | string | undefined | null): string {
  switch (role) {
    case "farmer":
      return "Farmer";
    case "trader":
      return "Trader";
    case "admin":
      return "Administrator";
    default:
      return "";
  }
}

/** Compact card subtitle, e.g. "Farmer · Account". Falls back to "Account". */
export function accountSubtitle(role: Role | string | undefined | null): string {
  const label = roleLabel(role);
  return label ? `${label} · Account` : "Account";
}
