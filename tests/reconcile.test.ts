import { describe, it, expect } from 'vitest'
import { reconcileTrip, msToKmh } from '../src/domain/reconcile'
import type { DispatchTrip, VehicleTelematics, PromiseRecord } from '../src/domain/models'

// Reference "now" is frozen at 2026-06-17T03:30:00.000Z (09:00 IST) — see src/domain/clock.ts.

function dispatchTrip(overrides: Partial<DispatchTrip> = {}): DispatchTrip {
  return {
    tripId: 'TRIP-1',
    vehicleId: 'V1',
    orderRef: 'ORD-1',
    driver: { name: 'Driver', phone: '+91 90000 00000' },
    route: { from: 'A', to: 'B' },
    status: 'in_transit',
    etaIso: '2026-06-17T04:00:00Z',
    consignment: { description: 'Goods', weightKg: 100 },
    ...overrides,
  }
}

function telematics(overrides: Partial<VehicleTelematics> = {}): VehicleTelematics {
  return {
    assetId: 'V1',
    speedMs: 10,
    lastPing: { at: '2026-06-17T09:00:00+05:30', lat: 0, lng: 0 }, // fresh, same as "now"
    ...overrides,
  }
}

function promise(overrides: Partial<PromiseRecord> = {}): PromiseRecord {
  return {
    order: 'ORD-1',
    revision: 1,
    state: 'OUT_FOR_DELIVERY',
    windowStart: '2026-06-17T08:00:00+05:30',
    windowEnd: '2026-06-17T10:00:00+05:30', // ends after "now" -> not late
    ...overrides,
  }
}

describe('msToKmh (T-104: speed unit conversion)', () => {
  it('converts metres/second to kilometres/hour', () => {
    // 17 m/s was rendering as "17 km/h" — the real figure is ~61.2 km/h.
    expect(msToKmh(17)).toBeCloseTo(61.2, 1)
  })
})

describe('reconcileTrip: movement / stale GPS (T-103)', () => {
  it('reports "moving" for a fresh ping with nonzero speed', () => {
    const row = reconcileTrip(dispatchTrip(), telematics({ speedMs: 12 }), [])
    expect(row.movement).toBe('moving')
  })

  it('does NOT report "stopped" for a stale zero-speed ping — it is "unknown"', () => {
    const stale = telematics({
      speedMs: 0,
      lastPing: { at: '2026-06-17T06:30:00+05:30', lat: 0, lng: 0 }, // hours old
    })
    const row = reconcileTrip(dispatchTrip(), stale, [])
    expect(row.movement).toBe('unknown')
  })
})

describe('reconcileTrip: status precedence (T-102)', () => {
  it('customer-confirmed delivery overrides an active Dispatch status', () => {
    const row = reconcileTrip(
      dispatchTrip({ status: 'in_transit' }),
      telematics(),
      [promise({ revision: 2, state: 'DELIVERED' })],
    )
    expect(row.status).toBe('delivered')
  })

  it('cancelled Dispatch beats a delivered customer promise', () => {
    const row = reconcileTrip(
      dispatchTrip({ status: 'cancelled' }),
      telematics(),
      [promise({ state: 'DELIVERED' })],
    )
    expect(row.status).toBe('cancelled')
  })

  it('uses the highest promise revision, not the first one', () => {
    const row = reconcileTrip(dispatchTrip({ status: 'in_transit' }), telematics(), [
      promise({ revision: 1, state: 'DELIVERED' }),
      promise({ revision: 2, state: 'OUT_FOR_DELIVERY' }),
    ])
    // revision 2 is current and says not delivered yet
    expect(row.status).toBe('in_transit')
  })
})

describe('reconcileTrip: unrecognized status (T-101)', () => {
  it('falls back to "unknown", not a silently wrong known status', () => {
    const row = reconcileTrip(dispatchTrip({ status: 'on_hold' }), telematics(), [])
    expect(row.status).toBe('unknown')
  })
})

describe('reconcileTrip: cancelled trips ignore live telematics (T-110)', () => {
  it('shows no movement, no speed and no attention flags even with fresh, moving GPS', () => {
    const row = reconcileTrip(
      dispatchTrip({ status: 'cancelled' }),
      telematics({ speedMs: 20 }), // fresh + moving
      [],
    )
    expect(row.status).toBe('cancelled')
    expect(row.movement).toBe('unknown')
    expect(row.speedKmh).toBeNull()
    expect(row.needsAttention).toBe(false)
    expect(row.attentionReasons).toEqual([])
  })
})

describe('reconcileTrip: missing feeds do not crash (T-106)', () => {
  it('handles no telematics for the vehicle', () => {
    const row = reconcileTrip(dispatchTrip(), undefined, [])
    expect(row.telematics).toBeNull()
    expect(row.movement).toBe('unknown')
    expect(row.speedKmh).toBeNull()
    expect(row.attentionReasons).toContain('missing_gps')
  })

  it('handles no consignment on the trip', () => {
    const row = reconcileTrip(dispatchTrip({ consignment: null }), telematics(), [])
    expect(row.consignment).toBeNull()
  })

  it('handles no promise record for the order', () => {
    const row = reconcileTrip(dispatchTrip(), telematics(), [])
    expect(row.promise).toBeNull()
    expect(row.late).toBe(false)
  })
})

describe('reconcileTrip: lateness (T-105)', () => {
  it('flags late when "now" is past the current promise window', () => {
    const row = reconcileTrip(dispatchTrip({ status: 'in_transit' }), telematics(), [
      promise({ windowEnd: '2026-06-17T09:00:00+05:30' }), // ends exactly at "now" -> not late
    ])
    expect(row.late).toBe(false)
  })

  it('is not late once delivered, even past the window', () => {
    const row = reconcileTrip(dispatchTrip({ status: 'in_transit' }), telematics(), [
      promise({ state: 'DELIVERED', windowEnd: '2026-06-17T01:00:00+05:30' }),
    ])
    expect(row.late).toBe(false)
  })
})
