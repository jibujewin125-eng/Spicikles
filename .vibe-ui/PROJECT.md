# Vibe UI Project Context

Last verified: 2026-10-24

## Audience and jobs

Spicikles is a Kerala spice-marketplace web app with three operator audiences and one admin audience:

- **Farmers** — daily-driver surfaces: dashboard (live rates chart), transaction calendar, profit
  analyser, listing inventory, responding to trader bids.
- **Traders** — portal, bid management (tables + modals), analytics, chat with farmers,
  settings.
- **Anonymous visitors** — marketing (home/features/about/pricing/contact), auth (login/register),
  legal/trust content.
- **Admins** — a server-paginated console (lists, detail pages, dialogs) with its own primitive kit.

Jobs to be done are time-critical and mobile-first: farmers check prices and take calls on phones;
traders scan bid tables and reply in chats between errands.

## Supported platforms and viewports

- Responsive web only (no native apps). Mobile-first with a persistent desktop sidebar +
  BottomNav/FAB on mobile.
- Census breakpoints: **390** (iPhone 14 class phones), **768** (tablet), **1366** (desktop).
- `-webkit-fill-available`/dvh handled at app-shell level; no browser-specific hacks elsewhere.

## Design system and conventions

- **Stack**: Next.js App Router, TypeScript, **Tailwind v3.4 (default breakpoints sm 640 / md 768 /
  lg 1024 / xl 1280)**, no `tailwindcss-animate` plugin (`slide-in-from-*`/`animate-in fade-*`
  utilities are NOT generated; the global `.animate-in` fadeUp and `.stagger-fade-in` classes are
  the motion language).
- **Dark-first** theme; tokens in `app/globals.css` (`brand`, `cardamom`, `turmeric`, `nutmeg`,
  `danger`, `success`, `border`, `muted`, background canvas vars). Raw `gray-*`/hex classes stay
  only inside the (rejected-for-now) Leaflet popup styling in `TraderMapView`.
- **Radii**: cards & floating surfaces (dialogs, sheets) = `rounded-xl`; small notes/blocks inside
  panels may be `rounded-lg`. Never mix `rounded-2xl` shells into dialog surfaces again.
- **Floating surfaces**: always `max-h-[calc(100dvh-2rem)] overflow-y-auto` + `w-[calc(100vw-2rem)]`
  (or the modal frame's `p-4` gutters) — short phones must never clip dialog actions.
- **Tables**: trader tables are hand-rolled with `overflow-x-auto` + `min-w` and use
  `px-3 sm:px-6` gutters; the last "secondary" column hides below `sm` (`hidden sm:table-cell`).
  Admin `DataTable` sits on `ui/table` (which owns its `overflow-auto` wrapper) — never add a
  second scroll container or a `sticky` header inside it (sticky cannot work against
  `ui/table`'s scrolling div; keep the header chrome `bg-card` only).
- **Pills**: two families. Shared shell `components/ui/StatusPill.tsx` (trend/status tone passed by
  the caller) for trader/dashboard surfaces; admin keeps `admin/primitives.StatusPill` with its
  domain `STATUS_STYLES` map (+ native `title` tooltip and `text-ellipsis` for long labels).
- **Admin primitives** (`components/admin/primitives.tsx`): `Note`, `StatTile` (optional `icon` +
  `children`), `SEVERITY_STYLES` (shared by attention + announcements), `DescriptionListItems`-style
  `KeyValue`, list states. Hand-copied note bars (`flex gap-2 rounded-lg border bg-card px-4 py-3
  text-xs`) must become `<Note>`; hand-copied severity maps must import `SEVERITY_STYLES`.
- **Charts**: recharts. On narrow plots use `interval="preserveStartEnd"` + `minTickGap`, compact
  `tickFormatter` (₹k), and shorten legend labels via `formatter` (click handlers map short labels
  back to full keys).
- **Viewport-dependent layout is CSS-only** (`md:hidden` / `hidden md:block`), never a JS
  `window.innerWidth` state — first paint must already match the viewport (FarmerInfoCard pattern).
- **Messages/chat** lock the shell column to `h-[100dvh] overflow-hidden` and bodies scroll
  inside (`flex-1 min-h-0 overflow-y-auto`) so the on-screen keyboard doesn't shear the layout.
- **Stagger-style inline `animationDelay` is dead weight** unless the target carries a real
  animation class (`stagger-fade-in`, `animate-bounce`). Do not re-add wrapper divs whose only
  style is a delay.

## Research and analytics

- Overflow census scripts (Playwright, temp harness):
  `C:\Users\USER\AppData\Local\Temp\opencode\vibe-ui-audit\{shoot,collapse-check,authed-pass3}.mjs`,
  screenshots in `...\shots\`.
- 2026-10-24 responsiveness audit found and fixed: edge-flush dialogs (B), clipped confirm
  dialogs (B), sidebar dead gap (H), swallowed suggestion dropdown (B), KPI/Market cramp, chart
  label crowding, JS mobile toggles, legal sidebar stack, dead chat padding, table overflow,
  duplicate content islands, admin dialog clipping + skeleton cramp + note-bar drift, and a set of
  dead components. All fixes are in the working tree (see the session implement report).
- **Rejected intentionally**: `PasswordSettings` custom strength bar (encodes severity colour the
  shared `Progress` can't; documented); Leaflet popup white surfaces (map identity, out of scope);
  register-page pill look (intentional contrast); admin emergency banner in `admin/layout.tsx`
  (unique blocking banner, not an info note).

## Known risks / open follow-ups

- The visual-QA account `qa.visual@test.com` no longer matches the backend (invalid
  credentials); visual authed passes now use a freshly registered `qa.visual2@test.com` trader
  (rate budget: `login:{email}:{ip}` = 5/5h — spent 2 passes total on the original, 1 fresh-email
  pass). Farmer-only authed surfaces (calendar, SpiceRateChart) are code-verified + census-only.
- Real-device dvh/keyboard behaviour (iOS Safari) not verified — desktop emulation only.
- Full `test:e2e` suite NOT run (deliberately; login budget + suite cost).
