# Spicikles Design System

## Design System Overview

Spicikles (Spicikles) is a full-stack spice trading platform built for Kerala spice farmers and traders. The design language is **dark-first** with warm, spice-inspired accent colors. It uses Tailwind CSS with a custom design token layer defined in `globals.css`, `@tailwindcss/typography` for content surfaces, and Radix UI primitives for accessible interactions.

**Core principles:**
- Dark canvas as default (`#090909`), light theme available via `.light` class toggle
- Spice-inspired palette: olive greens, cardamom greens, turmeric golds, warm neutrals
- Subtle depth through layered surfaces (`bg-canvas` → `bg-surface` → `bg-elevated`)
- Restraint — glow effects and gradients are reserved for emphasis, not decoration

---

## Color Palette

### Brand Green — the only green in the product

Every green in Spicikles is a step of one hue: the green ramp, anchored on
`#22c55e`. The logo, the buttons, the charts, the badges and the live indicators
are all this colour.

**History (do not undo).** The app previously had **11 distinct greens**, and the
most-used one (`--primary-hsl: 142 62% 28%` ≈ `#1B743C`) was not the brand
colour at all — the olive `#6B7F3A` appeared in only 2 places on the whole site.
Both were removed on 2026-09-27. Do not reintroduce an olive/emerald/deep-green
exception "just for" a component.

| Step | Hex | Role |
|---|---|---|
| `--brand-50` | `#f0fdf4` | Tinted backgrounds |
| `--brand-100` | `#dcfce7` | Tinted backgrounds |
| `--brand-200` | `#bbf7d0` | Dividers on tint |
| `--brand-300` | `#86efac` | Top of a two-step severity ramp (e.g. `JACKPOT`) |
| `--brand-400` | `#4ade80` | Green text on dark surfaces |
| `--brand-500` | `#22c55e` | **The brand green.** Logo, accents, chart strokes, glows |
| `--brand-600` | `#16a34a` | **Interactive fill** — every solid button, chip, active state |
| `--brand-700` | `#15803d` | Hover / pressed; green text on light surfaces |
| `--brand-800` | `#166534` | Deep fills, gauge tracks |
| `--brand-900` | `#14532d` | Shadows, deepest tint |

#### Why one hue but two values

A single value cannot be both a button fill and readable text in both themes.
Measured contrast, which drove the split:

| Colour | on `#090909` canvas | on `#ffffff` |
|---|---|---|
| `#22c55e` (500) | 8.7:1 | **1.9:1** |
| `#4ade80` (400) | 10.9:1 | **1.7:1** |
| `#16a34a` (600) | 6.1:1 | 3.3:1 |
| `#15803d` (700) | 4.6:1 | **5.0:1** |

So the roles are:

- **Solid fills → `--brand-600` `#16a34a`**, identical in both themes, white
  labels. Note this is 3.3:1: it passes AA for large text and UI shapes, and
  falls short of the 4.5:1 that a 14px label technically wants. This was a
  deliberate product decision. If it is ever made compliant, the one-line change
  is `--primary-hsl: 142 72% 29%` (green-700, 4.5:1 with white).
- **Green text on dark → `--brand-500`**, 6.9:1 measured in-app.
- **Green text on light → `--brand-700`**, 5.1:1 measured in-app.

**Use `text-brand-text` for any green text.** It is bound to `--brand-text-hsl`,
which is `142 71% 45%` in `:root` and `142 72% 29%` in `.light`, so one class is
correct in both themes. `text-brand-400` and `text-brand-500` are **not**
substitutable — both fall below 2:1 on white.

| Tailwind | Value |
|---|---|
| `bg-brand-500` … `bg-brand-900` | The scale above |
| `text-brand-text` | `--brand-text-hsl`, theme-aware. **Use this for green text.** |
| `bg-primary` / `text-primary` | `hsl(var(--primary-hsl))` = `142 76% 36%` (#16a34a) |
| `ring-primary`, `shadow-primary` | Same as `--primary-hsl` |
| `text-success` | `hsl(var(--success-hsl))` = #22c55e |
| `cardamom`, `cardamom-light` | Legacy aliases; green-700 in light theme, green-500/400 in dark |

RGB triplets are exposed for alpha tints: `--brand-rgb` (500),
`--brand-light-rgb` (400), `--brand-strong-rgb` (600), `--brand-deep-rgb` (700).
Use `rgb(var(--brand-rgb) / 0.15)` rather than a hard-coded `rgba(34,197,94,…)`.

### Spice Colors

| Token | Hex | Usage |
|---|---|---|
| `--cardamom` | `var(--brand-500)` dark / `var(--brand-700)` light | Chart strokes, live indicators |
| `--cardamom-light` | `var(--brand-400)` dark / `var(--brand-700)` light | Success text, live badges, links in prose |
| `--turmeric` | `#d97706` | Gold — accent, AI elements, premium highlights |
| `--turmeric-light` | `#f59e0b` | Bright gold — hover, emphasis |
| `--pepper` | `#292524` | Dark warm brown — deep surfaces |
| `--pepper-light` | `#44403c` | Lighter brown — hover on dark |
| `--cream` | `#f5f5f4` | Near-white — light mode foreground |
| `--nutmeg` | `#78350f` | Deep amber |
| `--saffron` | `#b45309` | Burnt amber — accent hover |
| `--brand-warm-white` | `#F3F3E9` | Light theme accents |
| `--brand-dark-grey` | `#1A1A1A` | Dark text (light theme) |
| `--brand-soft-grey` | `#7A7A7A` | Muted text (light theme) |

### Semantic Colors

| Token | Value | Tailwind class |
|---|---|---|
| `--primary` | `var(--brand-600)` = `#16a34a` | `bg-primary`, `text-primary` |
| `--primary-hover` | `var(--brand-700)` = `#15803d` | `.btn-primary:hover` |
| `--accent` | `var(--turmeric)` | `bg-accent`, `text-accent` |
| `--success` | `var(--brand-500)` = `#22c55e` dark, `--brand-700` light | `text-brand-text` preferred |
| `--danger` | `#dc2626` | `text-destructive` |
| `--warning` | `var(--turmeric)` | `text-warning` |
| `--text-primary` | `#f5f5f4` | `text-foreground` |
| `--text-secondary` | `#a8a29e` | `text-muted-foreground` |
| `--text-muted` | `#78716c` | — |

> `text-success` and `bg-success` produced **no CSS at all** before `success` was
> registered in `tailwind.config.js`. Seven call sites (analytics deltas, pricing
> ticks, the header live dot) were rendering colourless. Prefer `text-brand-text`
> over `text-success` so the value follows the theme.

### Surface Layers

| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#090909` | Page background |
| `--bg-surface` | `#141414` | Cards, panels (`.surface`) |
| `--bg-elevated` | `#1f1f1f` | Elevated cards, dropdowns (`.surface-elevated`) |
| `--bg-hover` | `rgba(243,243,233,0.06)` | Hover backgrounds |

### Borders

| Token | Value | Usage |
|---|---|---|
| `--border-color` | `#3a3532` | Default borders, `hsl(var(--border))` |
| `--border-strong` | `#333333` | Elevated borders |

---

## Brand Assets

### The mark

| Property | Value |
|---|---|
| File | `frontend/public/images/spicikles-symbol.png` |
| Size / format | 512×512, 32-bit ARGB, transparent |
| Marked as | `alt=""` + `aria-hidden` — decorative; the wordmark carries the name |
| Rendered via | `next/image`, so a 28px slot is served a 32px optimised variant |

The mark is a faceted leaf pair with an amber seed. It is **raster on purpose**:
the facets are shaded, so flattening it to a single-colour SVG would lose the
whole design. Do not "clean it up" into an SVG.

Colours sampled from the asset itself:

| Part | Hex |
|---|---|
| Bright leaf facet | `#11B451` |
| Dark leaf facet | `#02693A` |
| Seed / wordmark `i` | `#FAA526` |

Note the mark's greens are **not** the UI green (`#22c55e` / fill `#16a34a`).
That is intentional — the mark is the brand asset and is never recoloured. They
are close enough in hue to read as one family.

### The wordmark

Live text, not artwork:

```tsx
<span className="font-display font-semibold tracking-tight text-foreground" style={{ fontSize: size * 0.95 }}>
  Spic<span style={{ color: '#FAA526' }}>i</span>kles
</span>
```

- **Fraunces** (`--font-display`, already loaded) is the closest available face
  to the artwork's high-contrast serif.
- `text-foreground` makes it theme-aware: `#f5f5f4` on the dark canvas,
  `#1c1917` on light. The artwork's cream lettering would be invisible on white.
- The amber `i` honours the artwork's leaf-dot. Live text cannot recolour only a
  glyph's dot, so the whole glyph takes the amber — the same read.
- **Why not the raster lockup:** the only source is a 1600×800 JPEG with a
  baked-in black background and no alpha channel (`Format24bppRgb`). Using it
  as-is renders a black rectangle in light mode. Extracting it would need two
  theme variants, and at the 28px sidebar size the custom `k` ligature and
  hairline serifs turn to mud. Live text stays crisp, selectable and
  theme-correct at every size.

### Icons

| File | Size | Purpose |
|---|---|---|
| `frontend/public/icons/icon-192.png` | 192×192 | Browser tab, PWA |
| `frontend/public/icons/icon-512.png` | 512×512 | PWA, high-DPI |
| `frontend/public/icons/apple-touch-icon.png` | 180×180 | iOS home screen |
| `frontend/public/site.webmanifest` | — | `theme_color`/`background_color` `#090909`, `start_url: "/"` |

All generated from `spicikles-symbol.png` with high-quality bicubic downscaling
and the alpha channel preserved. The manifest declares `"purpose": "any"` only —
the mark fills its canvas edge to edge, so declaring it `maskable` would let a
launcher crop the leaves.

### `BrandLogo` API

Unchanged, and every call site depends on it:

```tsx
<BrandLogo variant="full" size={32} />      // mark + wordmark
<BrandLogo variant="symbol" size={56} />     // mark only (auth pages)
<BrandLogo variant="wordmark" size={32} />   // text only
```

Consumers: `layout/Header.tsx` (full ≥sm, symbol below), `layout/Sidebar.tsx`
(symbol when collapsed, full when expanded), `layout/Footer.tsx`,
`(auth)/login/page.tsx` and `(auth)/register/page.tsx` (symbol, 56px).

### Dead brand assets

Present in `public/images/` but referenced by nothing: `spicikles-symbol-clean.png`,
`brand-leaf.png`, `brand-seed.png`, `mark-top-leaf.png`. `brand-seed.png` is
where the `#FAA526` amber was sampled from, so keep it until that colour is
documented as a token. `public/animations/` also holds unused
`spicikles-loading.*` and `spicikles-intro.*` videos. `public/favicon.svg` and
`public/images/logo.svg` were **deleted** on 2026-09-27 (the old abstract swirl
and the old grey "KERALA SPICES" lockup).

---

## Typography

### Font Stack

| Role | Font | Variable | Tailwind class |
|---|---|---|---|
| Display | Fraunces (opsz, SOFT, WONK axes) | `--font-display` | `font-display` |
| Body | Inter | `--font-body` | `font-sans` |
| Serif / Prose | Source Serif 4 (400/500/600) | `--font-serif` | `font-serif` |
| Monospace | JetBrains Mono (400–700) | `--font-mono` | `font-mono` |

### Heading Scale

All headings use `font-display` (Fraunces), weight `600`, line-height `1.2`:

| Element | Size |
|---|---|
| `h1` | `2.25rem` (36px) |
| `h2` | `1.875rem` (30px) |
| `h3` | `1.5rem` (24px) |
| `h4` | `1.25rem` (20px) |
| `h5` | `1.125rem` (18px) |
| `h6` | `1rem` (16px) |

### Body

Default: `font-body`, `1rem`, line-height `1.65`.

### Legal / Editorial Prose (`.legal-prose`)

Long-form reading surface using `font-serif` at `1.0625rem`, line-height `1.8`. Headings switch to `font-body` for contrast. Links use `cardamom-light` with underline offset `3px` — green-400 in dark, green-700 in light. Mobile: reduces to `1rem` / `1.75` line-height.

### Typography Plugin

`@tailwindcss/typography` is configured with prose colors mapped to the design system tokens (foreground, muted.foreground, primary, card, border). Max width is `none` for full-width content.

---

## Spacing & Layout

### Spacing Scale

| Token | Value |
|---|---|
| `--space-1` | `0.25rem` (4px) |
| `--space-2` | `0.5rem` (8px) |
| `--space-3` | `0.75rem` (12px) |
| `--space-4` | `1rem` (16px) |
| `--space-5` | `1.25rem` (20px) |
| `--space-6` | `1.5rem` (24px) |
| `--space-8` | `2rem` (32px) |
| `--space-10` | `2.5rem` (40px) |
| `--space-12` | `3rem` (48px) |
| `--space-16` | `4rem` (64px) |

### Border Radius

| Token | Value | Tailwind |
|---|---|---|
| `--radius-sm` | `0.375rem` (6px) | — |
| `--radius-md` | `0.5rem` (8px) | `rounded-md` (Tailwind override: 6px) |
| `--radius-lg` | `0.75rem` (12px) | — |
| `--radius-xl` | `1rem` (16px) | `rounded-xl` (Tailwind override: 12px) |
| `--radius-2xl` | `1.5rem` (24px) | `rounded-2xl` (Tailwind override: 16px) |
| `--radius-full` | `9999px` | `rounded-full` |

### Shadows

| Token | Value |
|---|---|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.3)` |
| `--shadow-md` | `0 4px 6px -1px rgba(0,0,0,0.3), 0 2px 4px -2px rgba(0,0,0,0.2)` |
| `--shadow-lg` | `0 10px 15px -3px rgba(0,0,0,0.4), 0 4px 6px -4px rgba(0,0,0,0.3)` |
| `--shadow-glow-cardamom` | `0 0 20px rgb(var(--brand-deep-rgb) / 0.18)` |
| Tailwind `shadow-glow` | `var(--shadow-glow-cardamom)` |
| Tailwind `shadow-glow-ai` | `0 0 30px rgba(217,119,6,0.12)` |

### App Shell Layout

- **AppShell** — top-level layout container
- **Header** — fixed top, contains logo, search, user menu
- **Sidebar** — collapsible left navigation
- **Footer** — minimal, bottom of page
- **BottomNav** — mobile-only bottom tab bar with `pb-safe` for safe area insets
- Scrollbar: `4px` width, `border-color` thumb, `scrollbar-thin` utility for panels

### Floating Help Widget (`components/HelpWidget.tsx`)

A global bottom-right support affordance, mounted by `ClientLayout` after the loading gate. Renders on **every** page except `/admin/*`.

| Property | Value |
|---|---|
| Launcher | 48×48 `rounded-full`, `bg-card`, `border-border/60`, `text-primary` LifeBuoy 20px, layered shadow `0 8px 30px -6px rgba(0,0,0,0.35)`, `hover:scale-105` / `active:scale-95` |
| Position | `fixed right-4 lg:right-6 z-[1800]`; bottom = `env(safe-area-inset-bottom)` + `1.25rem`, raised to **+5rem** wherever the mobile BottomNav shares the corner |
| Panel | Width `min(22rem, 100vw − 2rem)`, max-height `min(80vh, 38rem)`, `rounded-2xl bg-card border border-border shadow-2xl`, anchored above the launcher and growing upward |
| Z-order | `z-[1800]` — above page content and the BottomNav, below the map's bottom sheet and the Leaf route overlay (`z-[3000]`) |
| Close | Header ✕, Escape key, and pointerdown outside — all return to the launcher |

**Views.** The panel's inner content is keyed (`form` → `sent` → `unlock` → `threads`) so the rise animation replays on the transitions that matter:

- *form* — 2×2 chip grid (icon + label, `aria-pressed` toggles), message textarea (2000-cap) and single email field; "Send message" stays disabled until both are valid
- *sent* — success check, "Message forwarded successfully", "You'll receive a message in [email] soon", a muted 2FA note marked with `ShieldCheck` (shown to **everyone** — submitting must not reveal account facts), "Check for a reply" + "Done"
- *unlock* — prefilled email + 6-digit authenticator code + "Back"; failures render a destructive alert whose text is the server's generic refusal (it must stay equally true for every failure cause)
- *threads* — the user's tickets with admin replies; empty state promises "Admins usually answer within a day"

**Motion.** Panel entrance and inner view changes use the `help-widget-rise` keyframes (`globals.css`): opacity 0→1 with a short upward drift, ~220ms ease-out. Reduced motion collapses it like every other keyframe. Inner views are keyed per transition so the motion reads as deliberate, not per keystroke.

**Admin echo.** The console's ticket pages share the same status vocabulary: `StatusPill` in `components/admin/primitives.tsx` gained an `answered` tone (cardamom family) alongside `open`/`closed`.

### Rate the app (`app/[locale]/reviews/page.tsx`)

A centered single-card form (`max-w-2xl`) where the signed-in farmer/trader rates the Spicikles experience. One row per account — the button label flips between **Submit rating** (first submission, HTTP 201) and **Update review** (HTTP 200 replace), decided purely by whether the account already has a row.

| Property | Value |
|---|---|
| Stars | 5 × lucide `Star` 34px buttons; hover/paint fill uses cardamom (`fill-[var(--cardamom)]`), idle stars `muted-foreground/60`; `active:scale-90` press, 150ms colour transition, `aria-pressed` per star, `aria-label="Rate N star(s)"` |
| Live label | Under the row (`aria-live="polite"`): "Tap a star" → Poor / Fair / Good / Very good / Excellent by hovered-or-selected value |
| Comment | Optional `Textarea` (4 rows), 1000-char cap with a right-aligned `n/1000` counter, stored trimmed (blank becomes NULL) |
| States | Centered pulse skeleton while loading/auth; `role="alert"` destructive banner for API errors; `role="status"` cardamom tinted thanks row after save; muted footnote: one review per account, visible only to the Spicikles team |

### App reviews (`app/[locale]/(admin)/admin/reviews/page.tsx`)

Console page under the **Overview** nav group (gated on `reviews.read`). Reads the single summary endpoint so nothing is modelled client-side:

- **Scorecard:** 3 `StatTile`s — average ("4.33 / 5"), total reviews, recommenders (4–5★ count + share of total); each shows "—" only before first load, and the empty case says "No ratings yet"
- **Distribution bars:** one row per star (5→1), mini `Stars` glyph row to the left, cardamom fill on a `muted` track scaled to the peak star count, per-row `aria-label` count on the right
- **Recent comments:** `divide-y` list of the 10 latest — author name else email, role `StatusPill`, "rated <relative time>", comment text or "No comment left."; empty state promises the section fills as written feedback arrives
- Errors render through the console's shared `ErrorState` (403 reads differently from offline); refresh buttons throughout

---

## Component Library

### Surface Primitives

| Class | Description |
|---|---|
| `.surface` | `bg-surface` + `1px border-color` border |
| `.surface-elevated` | `bg-elevated` + `1px border-strong` border |
| `.glass` | `rgba(35,31,28,0.85)` + `blur(16px)` — overlays only |
| `.glass-strong` | `rgba(23,18,15,0.92)` + `blur(24px)` — heavy overlays |

### Buttons

| Class | Style |
|---|---|
| `.btn-primary` | `var(--primary)` = `#16a34a`, white text, `0.875rem` / `600` weight, `radius-md`, hover → `primary-hover` (`#15803d`) |
| `.btn-secondary` | Transparent, border `border-color`, hover → `bg-hover` + `border-strong` |

**One green, one system.** `<Button>` (the `class-variance-authority` primitive in
`components/ui/button.tsx`) and the legacy `.btn-primary` / `.btn-secondary` CSS
classes are two implementations that must render the same green. Both resolve
through `--primary` / `--primary-hsl`, so repointing the token changes all of
them at once.

**Never hard-code a green.** No `bg-[#22c55e]`, no `text-emerald-400`, no
`bg-brand-500` for button text, no `rgba(34,197,94,…)`. Use `bg-brand-600` /
`bg-primary` for fills, `text-brand-text` for green text, and
`rgb(var(--brand-rgb) / a)` for tints. Sweeps on 2026-09-27 removed 48 hard-coded
`#22c55e` values, every `emerald-*` and `green-*` utility, and the olive
`#6B7F3A`; none have returned.

Off-system green buttons fixed in that sweep, for reference:
`OperationalCenter` (verify/checkbox/focus rings), `QuickAdministration`,
`NotFoundPage` (was black-on-green and bypassed `<Button>` entirely),
`calculator` (was `bg-emerald-600` with `shadow-emerald-900/20`).

### Badges

| Class | Style |
|---|---|
| `.badge` | Pill shape, `bg-hover`, `text-secondary`, border |
| `.badge-live` | Green-tinted — `rgba(22,101,52,0.15)` bg, `cardamom-light` text |
| `.badge-accent` | Gold-tinted — `rgba(217,119,6,0.15)` bg, `turmeric-light` text |

### Price Formatting

| Class | Color |
|---|---|
| `.price-up` | `var(--success)` — `#22c55e` |
| `.price-down` | `var(--danger)` — `#dc2626` |

### Loading States

- `.skeleton` / `.skeleton-shimmer` — gradient shimmer animation (`2s`/`1.5s`), `200%` background sweep
- `.animate-in` — fade-up entrance (`250ms ease-out`, `translateY(12px)` → `0`)

**The rule that matters:** data loading and route loading are different things
and must not share a treatment.

| Kind | Treatment |
|---|---|
| Data / component fetch | `.skeleton` shimmer, or the existing `Loader2` action spinner |
| Route / page transition | The Leaf Lottie overlay (below) — and nothing else |

The Leaf loader is reserved **exclusively** for route changes: `TransitionLink`
(`next/link` `onNavigate`), `useNavigationRouter` (`push`/`replace`/`back`/
`forward`) and browser back/forward. It must never appear for an API call, a
form submit, a button action or a `Suspense` boundary. An earlier attempt to
use it as a general spinner was reverted for this reason.

### Error States

**A failed load is not an empty state.** This is the rule that matters most in
a product where most screens are lists: "No conversations yet" and "No
messages yet" make a claim about the world ("nobody has written anything").
When a 404, a timeout or a rejected request renders that same copy, the UI
lies — and it lies in the most damaging direction, because a trader with three
unread messages was told the conversation was empty, with no hint that
anything had failed.

| Situation | Treatment |
|---|---|
| The request failed | An error panel: a destructive-tinted circle with `AlertCircle`, what went wrong in plain words, and a **Try again** button |
| The request succeeded and the list is empty | The empty state — with copy that matches the user's role and a way forward |
| Part of the page failed | Only that part shows the error; the rest of the page still renders |

Consequences that are not negotiable:

- An API helper **rejects** on failure. A helper that catches its own errors
  and returns `[]` turns every server-side problem into a silent empty list.
- The empty-state copy is **role-aware**. The farmer's "Express interest in a
  trader's bid → Browse Marketplace" is wrong for a trader, whose
  conversations arrive when a farmer expresses interest in one of *their* bids;
  their empty state says so and points at their bids.
- Never both. A failed load must never render the empty state alongside it,
  and an empty list must never render an error.

### Chat Error Panels

The chat surfaces use one shape for a failed load:

- A 56 px circle, `bg-destructive/10`, `border-destructive/30`, `AlertCircle`
  22 px in `text-destructive`
- A short title ("Couldn't load messages", "Couldn't load this conversation")
  in `text-sm font-semibold text-foreground`
- The server's message in `text-xs text-muted-foreground`, capped at
  `max-w-sm`
- A **Try again** button: `bg-primary text-primary-foreground`, `rounded-xl`,
  `text-sm font-semibold`, with a `RefreshCw` 14 px icon

The inbox's panel is the larger variant (64 px circle, `text-lg` title) — it
owns the page, so it may claim the space.

### Page Transition Overlay (Leaf Lottie)

`components/navigation/` — one overlay for the whole app, mounted by
`NavigationTransitionProvider` **outside** `AuthProvider` in `ClientLayout`.

| Property | Value |
|---|---|
| Asset | `public/animations/leaf_cube_loader.json` (240×240, `fr=60`, `ip=0`, `op=150` → 2.5s loop) |
| Container | `fixed inset-0 z-[3000] bg-background pointer-events-none`, `role="status"`, `aria-live="polite"` |
| Size | 96px desktop, 72px mobile |
| Enter / exit | 140ms / 200ms opacity |
| Minimum visible | 1000ms |
| Watchdog | 10s failsafe |
| Fallback | 220ms route-mismatch timeout, 180ms history settle |

**Why playback is started imperatively.** `lottie-react@3.1.2` computes
`autoplay && !matchMedia("(prefers-reduced-motion: reduce)").matches` internally
(`useLottieAnimation.js`). On any device with reduced motion — including any
Windows machine with animations turned off, which reports the media query as
`true` — the `autoplay` prop is silently ignored and only frame 0 is drawn. The
loader therefore passes `autoplay={false}` and calls `play()` from the engine's
`ready` subscription via `lottieRef`. Passing `autoplay` alone looks correct and
is not. The Lottie chunk is dynamically imported with `ssr: false` and
pre-warmed on idle so the first navigation never shows an empty overlay.

### Utility Classes

| Class | Purpose |
|---|---|
| `.scrollbar-hide` | Hides scrollbar entirely |
| `.scrollbar-thin` | Thin scrollbar (6px), `border-color` thumb |
| `.text-balance` | `text-wrap: balance` |
| `.pb-safe` | `env(safe-area-inset-bottom)` — mobile safe area |
| `.gradient-text` | Brand green gradient on text (brand 400 ? brand 500) |
| `.gradient-text-gold` | Turmeric gold gradient on text |
| `.gradient-surface` | Subtle diagonal gradient surface overlay |
| `.glow-primary` | Brand green glow shadow |
| `.glow-accent` | Turmeric glow shadow |
| `.glow-success` | Success green glow |
| `.glow-warning` | Warning gold glow |
| `.glow-danger` | Danger red glow |

### Radix UI

Account system uses Radix `dropdown-menu` for user menus. Theme toggling via `ThemeProvider` (class-based `dark`/`light` on `<html>`).

---

## Dark Theme

The dark theme is the default. The `<html>` element has class `dark` applied at server render.

**Toggle mechanism:** `ThemeProvider` component toggles `.dark` / `.light` on `<html>` with `suppressHydrationWarning` for SSR safety. Tailwind's `darkMode: "class"` reads this class.

**Dark palette key differences:**
- Canvas: `#090909` (near-black with warm undertone)
- Surfaces: `#141414` → `#1f1f1f` (layered depth)
- Text: `#f5f5f4` primary, `#a8a29e` secondary, `#78716c` muted
- Borders: `hsl(30 4% 22%)` — warm grey, not pure grey
- Selection highlight: `rgba(22,101,52,0.3)` — cardamom-tinted

**Light palette:** Canvas `#f8f7f4`, surfaces `#ffffff`/`#f0efec`, text `#1a1a1a`/`#525252`/`#737373`, borders `#e5e5e5`/`#d4d4d4`.

**Global border reset:** All elements inherit `border-color: hsl(var(--border))` via the base layer, ensuring consistent warm-toned borders across the UI.

---

## Map Design

- **Engine:** Leaflet + OpenStreetMap tiles
- **Clustering:** Supercluster via Web Worker for off-main-thread performance
- **Tile style:** Dark-compatible map tiles (CartoDB Dark Matter or similar)
- **Interactions:** Click clusters to expand, click markers for spice listing details
- **Design integration:** Map container uses `bg-canvas` background, marker popups use `.surface` or `.glass` panels
- **City-level location (traders):** a trader-set place publishes as an area, not a point - the marker gets a ~4 km soft halo circle (`primary` at 6% fill) so the "about here, roughly" quality is visible at a glance. The bottom sheet of a city row shows `place_label · landmark_note` (e.g. "Kottayam, Kerala · 4 km from Kottayam railway station") with a small `City area` pill; pin rows keep "N km away". The trader-facing set location bar sits above the map card: current place summary + a `Set location by city` primary button opening `CityLocationInput` (autocomplete suggestions in a floating card, landmark note with a live `/120` counter, inline privacy copy linking to the Privacy Policy, Remove alongside Save). Nothing in the city flow asks for coordinates from the user.
- **Trader bottom sheet is theme-locked white:** the portal card is explicit `bg-white` with a `gray-900`/`gray-600`/`gray-500` text ramp — NOT `bg-card`, which flips dark under the dark theme (the original dark-on-dark cards looked translucent over the map). Verified-badge border and hovers are pinned to white/`gray-100` the same way. Every number in the sheet is real: the hardcoded `★ 4.8 (124)` / "Response < 15 min" / "Trades 250+" tiles were removed (the schema has no per-trader rating) and replaced by an honest `New` chip in the header plus Distance / Zone tiles and the live bid's "active until" date. Buttons stay cardamom `primary` + `gray-100`.
- **Map eligibility is a shared location, not a live bid:** a verified trader with a location (and `profile_discoverable` on) is on the map even when they are not buying. The bid card has a second, honest state: "No active bid right now — this trader has shared a buying location but has no live price posted"; the header pill says "Not buying now" (gray, no pulse) instead of "Buying Now"; the marker reads `Trader` / `No active bid` instead of an invented `Buy/kg`; Contact Trader disappears (there is no bid to express interest in) and View Profile becomes the primary action, wired to `/traders/{id}` (Contact, when a live bid exists, goes to the same profile where interest is expressed). A trader with several bids still gets ONE marker: the API picks active-first, then latest.
- **The orange dot is a search handle, not a locked "you" pin:** turmeric dot with a 34 px grab target, `cursor: grab`, hover tooltip "Drag to search another area". Wherever it is dropped becomes the centre of the next **20 km** fetch — results for that region load automatically (no "Search this area" press), the open sheet closes, and the map pans to centre on the drop. Device re-fixing lives on the green Locate-me button (`useGeolocation.refresh()`, which bypasses the session cache); drags are never silently overridden by geolocation. The empty state is a floating white card: "No verified traders within 20 km — drag the orange dot to another spot…" — dismissible via a small ✕ (the card itself never intercepts map interaction; only the button is clickable). Dismissal persists across empty areas until a populated view is seen, then the hint re-arms for the next empty one.

---

## Responsive Design

### Breakpoints

Follows Tailwind defaults: `sm` (640px), `md` (768px), `lg` (1024px), `xl` (1280px).

### Mobile-Specific

- **BottomNav** replaces sidebar on mobile, with `pb-safe` for device safe areas
- `.legal-prose` font size reduces from `1.0625rem` to `1rem` at `max-width: 640px`
- `.legal-prose h2` margin-top reduces from `2.75rem` to `2.25rem` on mobile
- Scrollbar utilities allow horizontal scroll without visible scrollbars on touch devices
- Touch targets sized at minimum `44px` via padding utilities

### Desktop

- Sidebar + Header layout via `AppShell`
- Content area with `max-w` constraints for readability

### Split-Screen Workspaces

For tool pages where inputs and output belong on screen together (the Profit
Analyzer is the reference implementation, `app/[locale]/(farmer)/calculator/page.tsx`):

```tsx
<div className="grid grid-cols-1 items-start gap-5
                lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-6 xl:gap-8">
  <section aria-labelledby="input-panel-title">…</section>
  <section aria-labelledby="result-panel-title">…</section>
</div>
```

- Side by side from `lg` (1024px); single column below, input first
- `minmax(0, …)` on both tracks so a long unbroken value cannot force overflow
- `items-start` so panels keep their natural height instead of stretching
- Container capped (`max-w-[1500px]`) so ultrawide stays readable
- **Metric grids** use `grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4`. Four columns
  at 1280–1535px wrapped the labels onto two lines and read as cramped.
- Results are **derived from state, not fetched**: a `useMemo` over the parsed
  inputs recalculates on every keystroke, so there is no loading state, no
  debounce and no artificial delay. Async work (history, save) keeps its own
  spinner and nothing else does.

**Sticky result panels are deliberately not used.** The result column is taller
than the viewport, so `position: sticky` would either clip content or force a
nested scroll region. Panels stay in normal flow with `items-start`.

---

## Accessibility

- **Font smoothing:** `-webkit-font-smoothing: antialiased`, `-moz-osx-font-smoothing: grayscale` on all elements
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables all animations and transitions, sets `scroll-behavior: auto`
- **Focus management:** Radix UI primitives provide keyboard navigation and focus trapping for dropdowns, dialogs, and menus
- **Semantic HTML:** Headings follow hierarchy (`h1` → `h6`), links are unstyled (`text-decoration: none`), form elements inherit `font-family`
- **Color contrast:** Primary text `#f5f5f4` on `#090909` canvas exceeds WCAG AA (ratio ~16:1). Secondary text `#a8a29e` on `#090909` ~7:1.
- **Selection color:** brand-tinted `rgb(var(--brand-deep-rgb) / 0.3)` provides visible but non-distracting selection
- **Safe area:** `pb-safe` respects `env(safe-area-inset-bottom)` for iPhone notch/home indicator

---

## Animation & Motion

### Base Transition

```css
--transition-base: 150ms cubic-bezier(0.4, 0, 0.2, 1);
```

Used on buttons, links, and interactive elements for hover/press states.

### Keyframes

| Name | Duration | Effect |
|---|---|---|
| `fadeUp` | `250ms ease-out` | Opacity 0→1, translateY(12px→0). Used via `.animate-in` |
| `fadeSlideUp` | `500ms ease-out` | Opacity 0→1, translateY(12px→0). Used via `.stagger-fade-in` |
| `slideDown` | `200ms ease-out` | Opacity 0→1, translateY(-8px→0). Used via `.notification-enter` |
| `shimmer` | `2s` / `1.5s` linear infinite | Background position sweep for skeleton loading |
| `successPop` | `400ms ease-out` | Scale 0→1.2→1. Used via `.success-check` |
| `ishice-pulse` | `2s ease-in-out infinite` | Opacity 1→0.4→1. Used via Tailwind `animate-live-pulse` for live indicators |
| `help-widget-rise` | `~220ms ease-out` | Opacity 0→1 + upward drift. Help widget panel entrance and per-view transitions |

### Glow Effects

- `.glow-primary` — Cardamom green double-shadow (20px + 40px spread)
- `.glow-accent` — Turmeric gold double-shadow
- `.glow-success` / `.glow-warning` / `.glow-danger` — Single 12px spread glow for status indicators
- `.card-hover-glow` — Hover-triggered green glow + `translateY(-1px)` lift on admin cards

### Motion Principles

- **Entrance:** Elements animate in from below (`translateY(12px)`) — feels grounded, intentional
- **Exit:** Implicit via reduced opacity (no explicit exit animations defined)
- **Hover:** Subtle `transform` + `box-shadow` changes, `150ms` duration
- **Reduced motion:** All animations collapse to `0.01ms` duration when `prefers-reduced-motion: reduce` is active
