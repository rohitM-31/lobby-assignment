import { describe, it, expect } from 'vitest'
import { reconcileTrips } from '../src/domain/reconcile'

// This exists only to prove the runner works: `npm test`.
// (Fixed: this used to import a `reconcile` export that no longer exists —
// reconcile.ts exports `reconcileTrips`/`reconcileTrip`. The mismatch broke
// both this test file and FleetBoard.vue.)
describe('smoke', () => {
  it('reconcileTrips returns one row per dispatch trip', () => {
    const rows = reconcileTrips(
      [
        {
          tripId: 'T1',
          vehicleId: 'V1',
          orderRef: 'O1',
          driver: { name: 'A', phone: 'x' },
          route: { from: 'X', to: 'Y' },
          status: 'in_transit',
          etaIso: '2026-06-17T05:00:00Z',
          consignment: { description: 'g', weightKg: 1 },
        },
      ],
      [],
      [],
    )
    expect(rows).toHaveLength(1)
    expect(rows[0].tripId).toBe('T1')
  })
})
