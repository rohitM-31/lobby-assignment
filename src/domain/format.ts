// NOTE (T-104): telematics reports speed in metres/second. This used to take
// that raw m/s value and print it with a "km/h" label with no conversion
// (17 m/s rendered as "17 km/h" instead of ~61 km/h). `reconcile.ts` already
// converts to km/h once (`msToKmh`) — this formatter now expects that
// already-converted value, so there's exactly one place doing the conversion.
export function formatSpeed(speedKmh: number): string {
  return `${Math.round(speedKmh)} km/h`
}

export function formatEta(iso: string): string {
  return new Date(iso).toLocaleString()
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString()
}

export function formatWeight(kg: number): string {
  return `${kg.toLocaleString()} kg`
}

// NOTE: the old `isLate(etaIso, windowEnd)` helper that lived here has been
// removed. It compared Dispatch's planned ETA to the promise window with a
// naive string comparison, ignoring the "now" reference clock and crashing
// whenever a trip had no promise record. `reconcile.ts`'s `deriveLate` is the
// single source of truth for lateness now, exposed on each row as `row.late`.
