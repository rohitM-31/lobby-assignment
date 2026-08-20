import {
  STALE_AFTER_MS,
  type AttentionReason,
  type DispatchTrip,
  type MovementState,
  type PromiseRecord,
  type ReconciledTrip,
  type TripStatus,
  type VehicleTelematics,
} from './models'

import { promiseForOrder } from '../data/promises'
import { now } from './clock'

/**
 * Convert metres/second to kilometres/hour.
 */
export function msToKmh(speedMs: number): number {
  return speedMs * 3.6
}

/**
 * Returns true when the GPS ping is still considered live.
 */
export function isGpsFresh(
  telematics: VehicleTelematics | null | undefined,
): boolean {
  if (!telematics) {
    return false
  }

  const pingTime = new Date(telematics.lastPing.at).getTime()
  const currentTime = now().getTime()

  return currentTime - pingTime <= STALE_AFTER_MS
}

/**
 * Derive movement from telematics.
 *
 * IMPORTANT:
 * A stale 0 km/h reading is NOT "stopped".
 */
export function deriveMovement(
  telematics: VehicleTelematics | null | undefined,
): MovementState {
  if (!telematics) {
    return 'unknown'
  }

  if (!isGpsFresh(telematics)) {
    return 'unknown'
  }

  return telematics.speedMs > 0 ? 'moving' : 'stopped'
}

/**
 * Convert the Dispatch status vocabulary to the board vocabulary.
 *
 * If Dispatch already uses the board vocabulary, preserve it.
 */
export function normalizeStatus(status: string): TripStatus {
  const normalized = status
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')

  const aliases: Record<string, TripStatus> = {
    assigned: 'assigned',
    started: 'started',
    at_pickup: 'at_pickup',
    pickup: 'at_pickup',
    loaded: 'loaded',
    in_transit: 'in_transit',
    transit: 'in_transit',
    at_drop: 'at_drop',
    drop: 'at_drop',
    delivered: 'delivered',
    cancelled: 'cancelled',
    canceled: 'cancelled',
  }

  // T-101: previously fell back to 'assigned' for anything unrecognized
  // (e.g. Dispatch's "on_hold"), which silently misrepresented the trip
  // instead of just not knowing. Fall back to 'unknown' so it's visibly
  // flagged rather than confidently wrong.
  return aliases[normalized] ?? 'unknown'
}

/**
 * Customer delivery proof overrides Dispatch,
 * unless Dispatch has explicitly cancelled the trip.
 */
export function deriveStatus(
  dispatch: DispatchTrip,
  promise: PromiseRecord | undefined,
): TripStatus {
  const dispatchStatus = normalizeStatus(dispatch.status)

  // Rule 1:
  // Cancelled Dispatch beats everything.
  if (dispatchStatus === 'cancelled') {
    return 'cancelled'
  }

  // Rule 2:
  // Current customer revision saying DELIVERED
  // beats an otherwise active Dispatch status.
  if (promise?.state.toLowerCase() === 'delivered') {
    return 'delivered'
  }

  // Rule 3:
  // Dispatch is the authority otherwise.
  return dispatchStatus
}

/**
 * Determines whether the trip is late against
 * the current customer's promised window.
 */
export function deriveLate(
  promise: PromiseRecord | undefined,
  status: TripStatus,
): boolean {
  if (!promise) {
    return false
  }

  if (status === 'delivered' || status === 'cancelled') {
    return false
  }

  const currentTime = now().getTime()
  const windowEnd = new Date(promise.windowEnd).getTime()

  return currentTime > windowEnd
}

/**
 * Determine whether the feeds disagree in a way
 * an operator should see.
 */
export function hasStatusDisagreement(
  dispatch: DispatchTrip,
  promise: PromiseRecord | undefined,
  status: TripStatus,
): boolean {
  if (!promise) {
    return false
  }

  const dispatchStatus = normalizeStatus(dispatch.status)
  const customerDelivered =
    promise.state.toLowerCase() === 'delivered'

  if (dispatchStatus === 'cancelled') {
    return false
  }

  if (customerDelivered && status === 'delivered') {
    return dispatchStatus !== 'delivered'
  }

  return false
}

/**
 * Build attention reasons for a reconciled trip.
 */
export function deriveAttentionReasons(
  dispatch: DispatchTrip,
  promise: PromiseRecord | undefined,
  telematics: VehicleTelematics | null | undefined,
  status: TripStatus,
): AttentionReason[] {
  const reasons: AttentionReason[] = []

  if (deriveLate(promise, status)) {
    reasons.push('late')
  }

  if (!telematics) {
    reasons.push('missing_gps')
  } else if (!isGpsFresh(telematics)) {
    reasons.push('stale_gps')
  }

  if (hasStatusDisagreement(dispatch, promise, status)) {
    reasons.push('status_disagreement')
  }

  return reasons
}

/**
 * Reconcile one Dispatch trip against the two other feeds.
 */
export function reconcileTrip(
  dispatch: DispatchTrip,
  telematics: VehicleTelematics | undefined,
  promises: PromiseRecord[],
): ReconciledTrip {
  const promise = promiseForOrder(promises, dispatch.orderRef)

  const status = deriveStatus(dispatch, promise)

  // T-110: a cancelled trip still had its raw telematics rendered as live
  // movement/speed, and could still get flagged "needs attention" for stale
  // or missing GPS — as if ops should still be chasing a truck for a load
  // that's off the board. Once cancelled, live tracking and attention no
  // longer apply.
  const isCancelled = status === 'cancelled'

  const movement = isCancelled ? 'unknown' : deriveMovement(telematics)

  const speedKmh =
    !isCancelled && telematics ? msToKmh(telematics.speedMs) : null

  const attentionReasons = isCancelled
    ? []
    : deriveAttentionReasons(dispatch, promise, telematics, status)

  return {
    tripId: dispatch.tripId,
    vehicleId: dispatch.vehicleId,
    orderRef: dispatch.orderRef,

    driverName: dispatch.driver.name,

    route: {
      from: dispatch.route.from,
      to: dispatch.route.to,
    },

    status,

    etaIso: dispatch.etaIso,

    speedKmh,

    movement,

    telematics: telematics ?? null,

    consignment: dispatch.consignment,

    promise: promise ?? null,

    late: attentionReasons.includes('late'),

    needsAttention: attentionReasons.length > 0,

    attentionReasons,
  }
}

/**
 * Reconcile the complete board.
 */
export function reconcileTrips(
  dispatchTrips: DispatchTrip[],
  telematics: VehicleTelematics[],
  promises: PromiseRecord[],
): ReconciledTrip[] {
  const telematicsByVehicle = new Map<string, VehicleTelematics>()

  for (const vehicle of telematics) {
    telematicsByVehicle.set(vehicle.assetId, vehicle)
  }

  return dispatchTrips.map((dispatch) => {
    const vehicle = telematicsByVehicle.get(dispatch.vehicleId)

    return reconcileTrip(
      dispatch,
      vehicle,
      promises,
    )
  })
}