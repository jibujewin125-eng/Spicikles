// Shared i18n routing constants.
// Previously lived at frontend/i18n.ts, which next-intl v4 resolves as its
// request-config entry; the request config now lives in i18n/request.ts and
// shared exports move here (imported as "@/i18n/routing").
export const locales = ["en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";
