# Submission — Lobb Ops Fleet Board

Name: Moka Rohit Tatayya
Date: [fill in the date you submit]
Roughly how long you spent: [fill in honestly — this matters for the "scoping" evaluation]

> Keep this in your own words. We read it alongside your walkthrough, and the two
> should sound like the same person. Bullet points are fine — we're after your
> thinking, not polish.

---

## A. Triage

What's actually wrong, in the order you'd fix it, and how each symptom maps to the code.
Map tickets (T-1xx) to files/functions where you can.

| Priority | Ticket(s) | Where it lives (file / function) | Root cause | Fixing? |
|----------|-----------|----------------------------------|------------|---------|
| P0 | — (blocked everything) | `FleetBoard.vue` and `tests/example.test.ts` import `reconcile`, but `domain/reconcile.ts` exports `reconcileTrips`/`reconcileTrip` | Name mismatch — the app didn't build or run at all, and the smoke test didn't run either | Yes |
| P0 | T-107, T-108, T-111 | `FleetBoard.vue` → `load()` | Used `Promise.all` on the three feeds — one rejecting (e.g. `?fail=telematics`) rejected the whole load and `setRows` was never called, so the board rendered zero rows instead of just missing GPS bits. A slow feed (`?slow=`) hung forever with no loading/error UI to explain why | Yes |
| P0 | T-106 | `TripDetailDrawer.vue` | Read `row.telematics.*` and `row.consignment.*` with no null guard, so any trip with no live GPS or no consignment on file crashed the whole drawer | Yes |
| P0 | T-104 | `domain/format.ts` → `formatSpeed` | Took the raw telematics value (metres/second) and printed it with a "km/h" label with no conversion — 17 m/s showed as "17 km/h" instead of ~61 km/h | Yes |
| P0 | T-110 | `domain/reconcile.ts` → `reconcileTrip` | A cancelled trip still derived live movement/speed from telematics and could still get flagged for stale/missing GPS, as if ops should keep chasing a truck for a load that's off the board | Yes |
| P1 | T-105 (and a crash) | `TripRow.vue` | Recomputed "late" itself from `row.promise.windowEnd` using a naive string comparison against the *planned* ETA — ignored the frozen "now" clock, ignored promise revisions, and crashed outright on any trip with no promise record | Yes |
| P1 | Part B requirement | `AttentionPanel.vue` | "Needs attention" was an empty placeholder — nothing computed it | Yes |
| P1 | T-102, T-103 | `domain/reconcile.ts` → `deriveStatus`, `deriveMovement`, `isGpsFresh` | The precedence rules (customer-confirmed delivery beats an active Dispatch status; a stale zero-speed ping reads as "unknown," not "stopped") were already written correctly, but were unreachable because of the P0 build breakage above, and weren't being exercised by any test. Verified with new unit tests once the build was fixed | Yes |
| P2 | T-109 | `composables/usePollFleet.ts` | Polled every 3s unconditionally, including while the tab was backgrounded | Yes |
| P2 | T-101 | `domain/reconcile.ts` → `normalizeStatus`, `StatusBadge.vue` | An unrecognized Dispatch status (e.g. `on_hold`) was silently coerced to `assigned` — worse than a blank badge, because it's confidently wrong instead of visibly unknown | Yes |

I prioritised the build-breaking import mismatch first since nothing else can be verified until the app actually runs, then the correctness bugs that actively mislead ops (blank/stale/live-when-cancelled/wrong-units — these are the ones that erode trust in the board), then the crash-safety and missing Part B feature, then the lower-stakes background-polling and cosmetic status fixes last.

## B. What I changed, and why

The reconciliation — how you derive status, live movement, ETA/late, and "needs
attention" from the three feeds, and how you handled the disagreements:

- Status precedence is: cancelled (Dispatch) beats everything → customer-confirmed
  "delivered" (latest promise revision) beats an otherwise-active Dispatch status →
  otherwise Dispatch's own (normalized) status wins. An unrecognized Dispatch status
  falls back to `unknown` instead of being silently mapped to something wrong.
- Movement comes from telematics only when the GPS ping is fresh (within
  `STALE_AFTER_MS`); a stale ping — even at 0 speed — reads as `unknown`, never
  `stopped`, so a truck that's just gone quiet in a dead zone doesn't look parked.
- Lateness compares the frozen "now" clock against the *current* (highest-revision)
  promise window, and is always `false` once a trip is delivered or cancelled.
- Once a trip is cancelled, I stop deriving movement/speed from telematics and clear
  attention reasons entirely — a cancelled load doesn't need ops still watching its GPS.
- "Needs attention" and its reasons (`late`, `stale_gps`, `missing_gps`,
  `status_disagreement`) are all derived in one place (`reconcile.ts`) from the three
  inputs, not copied from a single feed.

The "Needs attention" view — what you surface and how you decided what counts:

- `AttentionPanel.vue` filters the store's reconciled rows down to `needsAttention`
  and lists each with its reason badges (late / stale GPS / no GPS / feeds disagree).
  It does no computation of its own — it just renders what `reconcile.ts` already
  decided, which keeps the "what counts as attention" logic in one testable place.

Separation of data / logic / presentation — what moved where, and why:

- `data/*.ts` only fetches and zod-validates each feed at the boundary — no business
  logic.
- `domain/reconcile.ts` is pure functions (no Vue, no DOM) that take the three feeds
  in and return the board's `ReconciledTrip[]` — this is what's unit tested.
- `stores/fleet.ts` just holds the reconciled rows and selection state.
- Components (`TripRow`, `TripDetailDrawer`, `AttentionPanel`, `StatusBadge`) only
  render `ReconciledTrip` fields — I removed the two places (`TripRow`'s own late
  calculation, `format.ts`'s old `isLate`) where a component was quietly
  re-deriving business logic instead of trusting the reconciled row.

Tests you added (what they prove):

- `tests/reconcile.test.ts` — status precedence (cancelled beats delivered beats
  in-transit), stale-vs-fresh GPS movement, unrecognized-status fallback, cancelled
  trips ignoring live telematics, missing telematics/consignment/promise not
  crashing, lateness against the current promise window, and the m/s→km/h
  conversion.
- Fixed the existing smoke test's broken import so `npm test` actually runs again.

## C. What I did NOT do, and why

Be specific — trade-offs against *this* code and the ~3–4h budget, not "focused on the
MVP."

- Didn't add `AbortController` cancellation for `withTimeout` — a feed that times out
  still finishes its request in the background, it's just ignored. Cheaper to build
  and fine given the fake network layer, but a real backend would want the request
  actually cancelled.
- Didn't add retry/backoff for a failed feed — it just surfaces a warning banner and
  picks itself back up on the next poll cycle (every 3s, or on tab refocus).
- Didn't extend `AttentionReason` to cover an `unknown` status — I fixed T-101 so it's
  visibly flagged as "Unrecognised" rather than silently wrong, but I didn't also wire
  it into `needsAttention`. An ops person scanning the attention panel wouldn't
  currently catch an unrecognized-status trip there; they'd have to spot the badge in
  the main table.
- Didn't add component-level tests (Vue Test Utils) for `TripDetailDrawer`,
  `AttentionPanel`, etc. — I put the test budget into the domain logic, since that's
  where the actual reconciliation bugs were; the components are now thin enough that
  the main risk left is presentational.

## D. One call I made on taste or architecture

Something you decided that someone could reasonably have done differently, and the
trade-off:

- For a cancelled trip, I still show its last-known telematics (last GPS time, fuel)
  in the detail drawer, but I zero out "live" movement/speed and drop it from
  attention. Someone could reasonably argue a cancelled trip should hide telematics
  entirely, since it's no longer relevant to ops. I kept the last-known values visible
  because they can be useful for after-the-fact questions ("where was that truck when
  the load got cancelled?"), while making sure nothing implies the truck is currently
  "live" or needs attention. It's a judgment call, not something any ticket specified.

## How to run

```bash
npm install
npm run dev
npm test
```

Anything we should know to run or review it:

- `npm run typecheck` and `npm run build` are both clean.
- To reproduce the incidents: `?fail=telematics` (or `?fail=promises`) simulates that
  feed erroring; `?slow=promises` (or `?slow=telematics`) simulates it hanging. Both
  can be combined, e.g. `?fail=telematics&slow=promises`.
