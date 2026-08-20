<script setup lang="ts">
import type { ReconciledTrip } from '../domain/models'
import StatusBadge from './StatusBadge.vue'
import { formatSpeed, formatTime, formatEta, formatWeight } from '../domain/format'

defineProps<{ row: ReconciledTrip }>()
defineEmits<{ (e: 'close'): void }>()
</script>

<template>
  <aside class="drawer">
    <button class="drawer__close" @click="$emit('close')">×</button>
    <h2>{{ row.route.from }} → {{ row.route.to }}</h2>
    <div class="subtle">{{ row.tripId }} · {{ row.driverName }}</div>

    <div class="kv"><span class="kv__k">Status</span><StatusBadge :status="row.status" /></div>
    <div class="kv"><span class="kv__k">ETA</span><span>{{ formatEta(row.etaIso) }}</span></div>

    <!-- T-106: this used to reach into row.telematics.* unconditionally and crash
         the whole drawer whenever a trip had no live GPS (dead zone, cancelled). -->
    <template v-if="row.telematics">
      <div class="kv">
        <span class="kv__k">Speed</span>
        <span>{{ row.speedKmh !== null ? formatSpeed(row.speedKmh) : '—' }}</span>
      </div>
      <div class="kv"><span class="kv__k">Last GPS</span><span>{{ formatTime(row.telematics.lastPing.at) }}</span></div>
      <div class="kv"><span class="kv__k">Fuel</span><span>{{ row.telematics.fuelPct ?? '—' }}%</span></div>
    </template>
    <p v-else class="subtle">No GPS data for this vehicle.</p>

    <h3>Consignment</h3>
    <!-- T-106: same crash for trips with no consignment on file. -->
    <template v-if="row.consignment">
      <div class="kv"><span class="kv__k">Goods</span><span>{{ row.consignment.description }}</span></div>
      <div class="kv"><span class="kv__k">Weight</span><span>{{ formatWeight(row.consignment.weightKg) }}</span></div>
    </template>
    <p v-else class="subtle">No consignment on file for this trip.</p>
  </aside>
</template>
