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

### Brand Colors

| Token | Hex | Usage |
|---|---|---|
| `--brand-olive` | `#6B7F3A` | Primary brand, CTAs, primary buttons |
| `--brand-olive-deep` | `#3E4A21` | Primary hover / pressed state |
| `--brand-warm-white` | `#F3F3E9` | Light theme accents |
| `--brand-dark-grey` | `#1A1A1A` | Dark text (light theme) |
| `--brand-soft-grey` | `#7A7A7A` | Muted text (light theme) |

### Spice Colors

| Token | Hex | Usage |
|---|---|---|
| `--cardamom` | `#166534` | Deep green — live indicators, positive states |
| `--cardamom-light` | `#22c55e` | Green — success, live badges, links in prose |
| `--turmeric` | `#d97706` | Gold — accent, AI elements, premium highlights |
| `--turmeric-light` | `#f59e0b` | Bright gold — hover, emphasis |
| `--pepper` | `#292524` | Dark warm brown — deep surfaces |
| `--pepper-light` | `#44403c` | Lighter brown — hover on dark |
| `--cream` | `#f5f5f4` | Near-white — light mode foreground |
| `--nutmeg` | `#78350f` | Deep amber |
| `--saffron` | `#b45309` | Burnt amber — accent hover |

### Semantic Colors

| Token | Hex | Tailwind class |
|---|---|---|
| `--primary` | `var(--brand-olive)` | `bg-primary`, `text-primary` |
| `--accent` | `var(--turmeric)` | `bg-accent`, `text-accent` |
| `--success` | `#22c55e` | `text-success` |
| `--danger` | `#dc2626` | `text-danger` |
| `--warning` | `var(--turmeric)` | `text-warning` |
| `--text-primary` | `#f5f5f4` | `text-foreground` |
| `--text-secondary` | `#a8a29e` | `text-muted` |
| `--text-muted` | `#78716c` | — |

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

Long-form reading surface using `font-serif` at `1.0625rem`, line-height `1.8`. Headings switch to `font-body` for contrast. Links use `cardamom-light` (`#22c55e`) with underline offset `3px`. Mobile: reduces to `1rem` / `1.75` line-height.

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
| `--shadow-glow-cardamom` | `0 0 20px rgba(22,101,52,0.15)` |
| Tailwind `shadow-glow` | `var(--shadow-glow-cardamom)` |
| Tailwind `shadow-glow-ai` | `0 0 30px rgba(217,119,6,0.12)` |

### App Shell Layout

- **AppShell** — top-level layout container
- **Header** — fixed top, contains logo, search, user menu
- **Sidebar** — collapsible left navigation
- **Footer** — minimal, bottom of page
- **BottomNav** — mobile-only bottom tab bar with `pb-safe` for safe area insets
- Scrollbar: `4px` width, `border-color` thumb, `scrollbar-thin` utility for panels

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
| `.btn-primary` | Olive background, white text, `0.875rem` / `600` weight, `radius-md`, hover → `primary-hover` |
| `.btn-secondary` | Transparent, border `border-color`, hover → `bg-hover` + `border-strong` |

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

### Utility Classes

| Class | Purpose |
|---|---|
| `.scrollbar-hide` | Hides scrollbar entirely |
| `.scrollbar-thin` | Thin scrollbar (6px), `border-color` thumb |
| `.text-balance` | `text-wrap: balance` |
| `.pb-safe` | `env(safe-area-inset-bottom)` — mobile safe area |
| `.gradient-text` | Cardamom green gradient on text |
| `.gradient-text-gold` | Turmeric gold gradient on text |
| `.gradient-surface` | Subtle diagonal gradient surface overlay |
| `.glow-primary` | Cardamom glow shadow |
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

---

## Accessibility

- **Font smoothing:** `-webkit-font-smoothing: antialiased`, `-moz-osx-font-smoothing: grayscale` on all elements
- **Reduced motion:** `@media (prefers-reduced-motion: reduce)` disables all animations and transitions, sets `scroll-behavior: auto`
- **Focus management:** Radix UI primitives provide keyboard navigation and focus trapping for dropdowns, dialogs, and menus
- **Semantic HTML:** Headings follow hierarchy (`h1` → `h6`), links are unstyled (`text-decoration: none`), form elements inherit `font-family`
- **Color contrast:** Primary text `#f5f5f4` on `#090909` canvas exceeds WCAG AA (ratio ~16:1). Secondary text `#a8a29e` on `#090909` ~7:1.
- **Selection color:** Cardamom-tinted `rgba(22,101,52,0.3)` provides visible but non-distracting selection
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
