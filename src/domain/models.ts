import type { DispatchTrip, Consignment } from '../data/dispatch'
import type { VehicleTelematics } from '../data/telematics'
import type { PromiseRecord } from '../data/promises'

export type {
  DispatchTrip,
  Consignment,
  VehicleTelematics,
  PromiseRecord,
}

/** A GPS ping older than this is no longer "live". */
export const STALE_AFTER_MS = 5 * 60 * 1000

/** The vocabulary the BOARD speaks. */
export const TRIP_STATUSES = [
  'assigned',
  'started',
  'at_pickup',
  'loaded',
  'in_transit',
  'at_drop',
  'delivered',
  'cancelled',
  // T-101: Dispatch statuses we don't have a mapping for (e.g. "on_hold")
  // used to be silently coerced to 'assigned' — a truck on hold looked like
  // a truck that just hadn't started, which is worse than admitting we
  // don't know. 'unknown' is an honest, visibly-flagged fallback instead.
  'unknown',
] as const

export type TripStatus = (typeof TRIP_STATUSES)[number]

/**
 * Movement state derived from telematics.
 *
 * Fresh GPS:
 *   speed > 0 -> moving
 *   speed === 0 -> stopped
 *
 * Stale/missing GPS:
 *   unknown
 */
export const MOVEMENT_STATES = [
  'moving',
  'stopped',
  'unknown',
] as const

export type MovementState = (typeof MOVEMENT_STATES)[number]

export const ATTENTION_REASONS = [
  'late',
  'stale_gps',
  'missing_gps',
  'status_disagreement',
] as const

export type AttentionReason = (typeof ATTENTION_REASONS)[number]

/**
 * The shape the board renders.
 */
export interface ReconciledTrip {
  tripId: string
  vehicleId: string
  orderRef: string
  driverName: string
  route: {
    from: string
    to: string
  }

  status: TripStatus

  etaIso: string


  speedKmh: number | null

  movement: MovementState

  telematics: VehicleTelematics | null

  consignment: Consignment | null

  promise: PromiseRecord | null

  late: boolean

  needsAttention: boolean

  attentionReasons: AttentionReason[]
}