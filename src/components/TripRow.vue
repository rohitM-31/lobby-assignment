<script setup lang="ts">
import type { ReconciledTrip } from '../domain/models'
import StatusBadge from './StatusBadge.vue'
import { formatEta } from '../domain/format'

defineProps<{ row: ReconciledTrip }>()
defineEmits<{ (e: 'open'): void }>()
</script>

<template>
  <tr @click="$emit('open')">
    <td class="subtle">{{ row.tripId }}</td>
    <td><span class="route">{{ row.route.from }} → {{ row.route.to }}</span></td>
    <td>{{ row.driverName }}</td>
    <td><StatusBadge :status="row.status" /></td>
    <td>
      {{ formatEta(row.etaIso) }}
      <!-- T-105/T-106: this used to call a local isLate(row.etaIso, row.promise.windowEnd),
           which crashed on trips with no promise record and disagreed with the
           domain-derived lateness (wrong "now", wrong promise revision). row.late
           is the single source of truth, already computed in reconcile.ts. -->
      <span
        v-if="row.late"
        class="badge"
        style="color: var(--bad); border-color: var(--bad)"
      >
        late
      </span>
    </td>
  </tr>
</template>
