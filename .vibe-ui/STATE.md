# Current Vibe UI Engagement

Mode: improve
Scope: the market-rate card (`frontend/components/rates/RateCard.tsx`) and the
meaning of the `is_indicative` flag behind it.

## Checklist

- [x] Read the live payload the card is rendered from (`GET /rates/live`) and
      the chart beside it (`GET /rates/chart`).
- [x] Read the flag's producers (`upsert_live_rate`, `check_data_freshness`)
      and its consumers (the card, `lib/rates.ts`, `admin/health`).
- [x] Established what the source actually publishes: the Board's rows are
      dated in IST, and it quotes nutmeg on the days it chooses - 5 days
      without a nutmeg row was normal for it.
- [x] Separated the three states the card was conflating into one:
      source unreachable / published today / published earlier.
- [x] Implemented in the existing system: the shared `Badge` primitive, the
      existing `Rate` type, the Board's existing IST dates.
- [x] Covered the states: `frontend/__tests__/rate-card.test.tsx`.
- [x] Verified against the deployed application and the live API.

## Evidence

- Live API, after the fix: nutmeg `is_indicative=false`, `stale=false`,
  `auction_date=2026-11-09`, `previous_price_per_kg=615.0`,
  `change_percent=0.0` - two Board prices compared, not a Board price
  against a KisanDeals one.
- Live chart, after the fix: the Board's own series (Rs.595 on 15-Oct
  through Rs.615 on 09-Nov) with carry-forward on the days it did not
  publish. Before it was a flat Rs.647 line from a source that answers 403
  to this deployment.
- `npx eslint . --max-warnings 0` clean; 129 frontend tests pass.

## Decisions

- **`is_indicative` means "we are not in sync with the source"** - the
  meaning it has everywhere else in the platform. It was being set because
  a publisher was quiet, which is a different thing, and the copy for it
  ("source recovering") says the source is failing.
- **The price's age is shown rather than flagged.** "As of 9 Nov" says it
  without raising a false alarm; the destructive "Stale" badge is kept for
  the case it was written for.
- **"Today" is judged in IST**, because that is the timezone the Board's rows
  are dated in. Otherwise the same card would disagree with itself
  depending on where the reader is.
- **No copy was rewritten for the sake of it.** The stale note still reads
  "source recovering", because by then it is true.
