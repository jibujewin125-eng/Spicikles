# PROMPT: Rebuild the Spicikles Admin Dashboard

## Role
You are a senior product designer + frontend engineer with deep expertise in data-dense admin dashboards, dark-mode design systems, and modern React/Next.js UI.

## Mission
Redesign and rebuild the **Admin Dashboard** for **Spicikles** — a spice trading marketplace connecting Kerala's farmers and traders with real-time commodity price data. Keep the existing dark, spice-inspired design language but elevate it to a world-class analytics dashboard. Improve information architecture, data visualization, interactions, and visual polish while reusing the existing API and design tokens.

## Tech Stack (MUST use)
- **Frontend**: Next.js 14 (App Router), React 18, TypeScript, Tailwind CSS v3, `lucide-react` icons, `next-intl` (locale in path: `/{locale}/admin`)
- **Backend**: FastAPI at `https://spicikles.onrender.com`, proxied via Next.js rewrites (`/api/admin/*` → `/admin/*`)
- **Styling**: CSS variables (design tokens) defined in `app/globals.css`, used via Tailwind arbitrary values like `bg-[var(--bg-surface)]`, `text-primary`, `bg-card`, `border-border`, `bg-muted/30`

## The Existing Design Language (MUST PRESERVE THE TOKENS)

### Color tokens (dark, "spice market" theme)
```css
--cardamom: #166534;  --cardamom-light: #22c55e;   /* primary green */
--turmeric: #d97706;  --turmeric-light: #f59e0b;   /* accent gold */
--pepper: #292524;    --pepper-light: #44403c;
--cream: #f5f5f4;
--nutmeg: #78350f;    --saffron: #b45309;
/* Surfaces */
--bg-canvas: #17120f;  --bg-surface: #231f1c;  --bg-elevated: #2d2825;
--bg-hover: rgba(245,245,244,0.06);
--text-primary: #f5f5f4; --text-secondary: #a8a29e; --text-muted: #78716c;
--border-color: #3a3532; --border-strong: #57534e;
--primary: var(--cardamom); --primary-hover: #15803d;
--accent: var(--turmeric); --accent-hover: #b45309;
--success: #22c55e; --danger: #dc2626; --warning: var(--turmeric);
/* HSL twins for Tailwind: --background: 30 8% 8%; --foreground: 30 8% 96%;
   --card: 25 8% 13%; --primary-hsl: 142 62% 28%; --accent-hsl: 35 92% 42%; */
```

### Typography
- Display/headings: `"Fraunces", Georgia, serif` (`--font-display`) — headings use `font-extrabold`, `tracking-tight`
- Body: `"Inter"` (`--font-body`); Mono: `"JetBrains Mono"`
- Page titles: `text-xl sm:text-2xl font-extrabold tracking-tight`

### Radius / shadow / motion
- Radii: `rounded-xl` (cards/containers), `rounded-lg`, `rounded-2xl`, `rounded-full` (pills), `rounded-md` (buttons)
- Shadows: `shadow-sm/md/lg` + `--shadow-glow-cardamom: 0 0 20px rgba(22,101,52,0.15)`
- Transitions: `transition-all duration-200/300`, active states use `active:scale-90`
- Page entry: `animate-in` (fadeUp 250ms), skeleton shimmer on load

### Reusable CSS utilities (already in globals.css)
- `.surface` / `.surface-elevated` (surface + border)
- `.glass` / `.glass-strong` (blurred overlays — use for sticky header when scrolled)
- `.btn-primary` / `.btn-secondary` (spice-green primary pill/rounded buttons)
- `.price-up` / `.price-down` (success/danger price colors)
- `.badge` / `.badge-live` / `.badge-accent`
- `.skeleton` shimmer, `.gradient-text` (green) / `.gradient-text-gold` (gold), `.glow-primary` / `.glow-accent`, `.scrollbar-hide`

## App Shell / Layout Context (current)
- `AppShell`: fixed `Sidebar` (w-64, dark `--bg-canvas`, right border, mobile slide-in with backdrop) + `Header` (sticky, h-16, glass on scroll, contains logo "Spicikles" with leaf icon in green rounded square, breadcrumb, "Live Market" pulsing-dot pill, notification bell, avatar) + `BottomNav` on mobile + `Footer` on landing pages only
- Admin is only reachable when `user.role === "admin"` (else `router.replace("/")`); route guard with `useAuth()`
- Sidebar admin entry: ShieldCheck icon, label "Admin", roles: ["admin"]

## The Current Admin Dashboard — Inventory of Every Element
The existing page (`app/[locale]/(admin)/admin/page.tsx`, a client component) is **functional but visually plain** — a single column with two rows of cards. Full inventory:

1. **Header row**: eyebrow label ("Admin", green dot + uppercase tracking-wider, text-xs) + `h1 "Admin Dashboard"` (text-xl font-extrabold) + right-aligned outline "Refresh" button (RefreshCw icon, `variant="outline" size="sm"`).
2. **Metric cards row** — `grid grid-cols-2 md:grid-cols-4 gap-3`:
   - 4 `Card` components (`p-5 border-border bg-card`), each: `w-10 h-10 rounded-xl` icon tile (bg-primary/10 + text-primary for Farmers/Total Users; `bg-amber-500/10 text-amber-400` for Traders) + big number `text-2xl font-black` + label `text-sm text-muted-foreground`
   - Icons: Users, Store, Gavel
   - Metrics: **Farmers**, **Traders**, **Total Users**, **Active Bids** (from `/api/admin/stats`)
   - Numbers show "—" when loading
3. **Left card — "Pending Verifications"** (ShieldCheck icon header):
   - Badge `variant="outline"` amber "N pending" count
   - States: skeleton pulse while loading → trader rows (`flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border`) with avatar circle (`bg-amber-500/10`, first letter of store name), store name + `zone · Joined <date>` (en-IN locale) → **Approve** button (CheckCircle icon, loading "..." state) → `EmptyState "All clear"` when none
   - Approving optimistically removes the row and bumps `active_traders` count locally
4. **Right card — "System Health"** (Server icon):
   - `grid grid-cols-2 gap-3` of 4 service tiles, each `p-4 rounded-xl border` — healthy: `bg-primary/5 border-primary/20` + green; unhealthy: `bg-amber-500/5 border-amber-500/20` + amber
   - Tiles: **API Status** (health.api), **Database** (health.database), **Last Scrape** (formatted `toLocaleString("en-IN")`), **WebSocket** (hardcoded "Active")
   - Each tile: icon + name (text-sm font-semibold) + `<Badge dot>` status
5. **Missing elements** (opportunities you should design in): charts, user growth, recent signups list (data exists in API), trader list with search/filter/verify-all, scrape activity log, price trends, zone/geography breakdown.

## Backend API — Exact Contract (DO NOT CHANGE ENDPOINTS)
All routes require admin auth; proxy via `/api/admin/*` in the frontend with `credentials: "include"`.

**GET `/api/admin/stats`** → returns:
```json
{
  "total_users": int, "active_farmers": int, "active_traders": int,
  "total_trades": int,
  "recent_users": [{ "id", "name", "email", "role", "created_at" }]  // last 10
}
```

**GET `/api/admin/health`** → returns:
```json
{
  "database": "Connected" | "Error", "database_healthy": bool,
  "last_scrape": ISO timestamp | null,      // latest live_rates.scraped_at
  "api": "Operational", "api_healthy": true
}
```

**GET `/api/admin/traders?verified=true|false`** → array of:
```json
[{ "id", "user_id", "store_name", "verified": bool, "zone": string|null, "created_at": ISO }]
```

**PATCH `/api/admin/traders/{trader_id}/verify`** → `{ "id", "store_name", "verified": true }`

**PATCH `/api/admin/traders/{trader_id}`** with optional fields `store_name, zone, address, contact_phone`.

## Design Goals & Requirements for the New Dashboard
1. **Single-page, dashboard-first hierarchy**: top KPI strip → charts row → operational tables. Use `max-w-7xl mx-auto px-4 sm:px-6 pt-16` page frame, responsive down to mobile.
2. **Elevate the KPI cards**: trend indicators (vs. last 30d — derive plausible deltas from `created_at`), small sparklines (a `Sparkline` SVG component pattern exists in the codebase), richer iconography.
3. **Add data visualization**: user growth / role-mix chart, trader verification funnel, recent users feed (data is in `stats.recent_users`), and a scrape-activity panel using `last_scrape`.
4. **Keep pending verifications prominent** but add: search filter by store name/zone, sort, verify with animated success state, empty state with illustration vibe.
5. **System health**: keep the 4 tiles, add uptime semantics — pulsing dot badges, "healthy" green glow (`glow-primary`), graceful amber warning for unhealthy.
6. **Polish details**: card headers with icon + title, subtle hover lift on cards, staggered `animate-in` on load, shimmer skeletons, consistent `border-border` + `bg-card`, lucide icons sized w-4/w-5, Indian date formatting (`en-IN`).
7. **Accessibility**: aria-labels on icon buttons, contrast-conscious muted text, focus rings.
8. **Output**: provide complete, production-ready TypeScript/TSX code for the new admin page(s) plus any new components, reusing `Card`, `Badge`, `Button`, `EmptyState` from `@/components/ui/*`, and the CSS variables above. No new npm dependencies unless strictly necessary (pure SVG charts preferred).
