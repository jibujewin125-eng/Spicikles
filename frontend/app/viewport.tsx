import type { Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // Lets the layout extend under the Android system bars so
  // env(safe-area-inset-bottom) resolves and the bottom navigation bar can
  // pad itself clear of the gesture bar. Kept in sync with the viewport
  // export in app/layout.tsx, which is the one that renders the tags.
  viewportFit: "cover",
};
