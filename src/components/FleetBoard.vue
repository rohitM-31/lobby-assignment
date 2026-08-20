<script setup lang="ts">
import { ref } from 'vue'
import { useFleetStore } from '../stores/fleet'
import { getDispatch } from '../data/dispatch'
import { getTelematics } from '../data/telematics'
import { getPromises } from '../data/promises'
import { withTimeout } from '../data/http'
import { reconcileTrips } from '../domain/reconcile'
import { usePollFleet } from '../composables/usePollFleet'
import TripRow from './TripRow.vue'
import TripDetailDrawer from './TripDetailDrawer.vue'
import AttentionPanel from './AttentionPanel.vue'

const store = useFleetStore()

// T-111: no loading/error state at all before this — a fresh load rendered
// a flash of an empty table, and a feed error rendered an empty page with
// nothing to explain why.
const loading = ref(true)
const loadError = ref<string | null>(null)
const feedWarnings = ref<string[]>([])

// T-108: the field network can hang a feed indefinitely (?slow=). Racing
// each feed against a timeout means one hung feed degrades that feed
// instead of freezing the whole board forever.
const FEED_TIMEOUT_MS = 5000

async function load() {
  // T-107: this used to be Promise.all — one feed rejecting (e.g.
  // ?fail=telematics) rejected the whole load, so store.setRows was never
  // called and the board rendered zero rows, not just missing GPS bits.
  // Promise.allSettled lets each feed fail independently.
  const [dispatchResult, telematicsResult, promisesResult] =
    await Promise.allSettled([
      withTimeout(getDispatch(), FEED_TIMEOUT_MS, 'dispatch'),
      withTimeout(getTelematics(), FEED_TIMEOUT_MS, 'telematics'),
      withTimeout(getPromises(), FEED_TIMEOUT_MS, 'promises'),
    ])

  const warnings: string[] = []

  if (telematicsResult.status === 'rejected') {
    warnings.push(
      `Telematics feed unavailable — live position and speed may be missing. (${telematicsResult.reason?.message ?? 'unknown error'})`,
    )
  }
  if (promisesResult.status === 'rejected') {
    warnings.push(
      `Customer ETA feed unavailable — late flags may be incomplete. (${promisesResult.reason?.message ?? 'unknown error'})`,
    )
  }

  if (dispatchResult.status === 'rejected') {
    // Dispatch is the spine — no trips exist without it. Keep whatever
    // rows are already on screen rather than wiping the board to empty.
    loadError.value = `Dispatch feed unavailable — showing last known data. (${dispatchResult.reason?.message ?? 'unknown error'})`
    feedWarnings.value = warnings
    loading.value = false
    return
  }

  loadError.value = null
  feedWarnings.value = warnings

  const trips = dispatchResult.value
  const vehicles =
    telematicsResult.status === 'fulfilled' ? telematicsResult.value : []
  const promises =
    promisesResult.status === 'fulfilled' ? promisesResult.value : []

  store.setRows(reconcileTrips(trips, vehicles, promises))
  loading.value = false
}

usePollFleet(load)
</script>

<template>
  <div class="toolbar">
    <button @click="load">Refresh</button>
    <span class="subtle">{{ store.rows.length }} active trips</span>
  </div>

  <p v-if="loadError" class="banner banner--error">{{ loadError }}</p>
  <p v-for="warning in feedWarnings" :key="warning" class="banner banner--warning">
    {{ warning }}
  </p>

  <p v-if="loading && store.rows.length === 0" class="subtle">Loading fleet…</p>

  <template v-else>
    <AttentionPanel />

    <table class="board">
      <thead>
        <tr>
          <th>Trip</th>
          <th>Route</th>
          <th>Driver</th>
          <th>Status</th>
          <th>ETA</th>
        </tr>
      </thead>
      <tbody>
        <TripRow
          v-for="row in store.sortedRows"
          :key="row.tripId"
          :row="row"
          @open="store.select(row.tripId)"
        />
      </tbody>
    </table>
  </template>

  <TripDetailDrawer
    v-if="store.selected"
    :row="store.selected"
    @close="store.clearSelection()"
  />
</template>
