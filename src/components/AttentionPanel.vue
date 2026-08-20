<script setup lang="ts">
import { computed } from 'vue'
import { useFleetStore } from '../stores/fleet'
import type { AttentionReason } from '../domain/models'

const store = useFleetStore()

// Part B: the board's own needsAttention/attentionReasons are already
// derived in domain/reconcile.ts from the three feeds (late against the
// promised window, stale/missing GPS, feeds disagreeing on status). This
// panel just surfaces that — it doesn't compute anything of its own.
const attentionRows = computed(() =>
  store.rows.filter((row) => row.needsAttention),
)

const REASON_LABELS: Record<AttentionReason, string> = {
  late: 'Late',
  stale_gps: 'Stale GPS',
  missing_gps: 'No GPS',
  status_disagreement: 'Feeds disagree',
}
</script>

<template>
  <section class="attention">
    <h3 class="attention__title">Needs attention</h3>

    <p v-if="attentionRows.length === 0" class="subtle">Nothing flagged.</p>

    <ul v-else class="attention__list">
      <li v-for="row in attentionRows" :key="row.tripId" class="attention__item">
        <span class="attention__trip">{{ row.tripId }}</span>
        <span class="subtle">{{ row.route.from }} → {{ row.route.to }} · {{ row.driverName }}</span>
        <span class="attention__reasons">
          <span
            v-for="reason in row.attentionReasons"
            :key="reason"
            class="badge"
            style="color: var(--bad); border-color: var(--bad)"
          >
            {{ REASON_LABELS[reason] }}
          </span>
        </span>
      </li>
    </ul>

    <span class="attention__hint subtle">
      {{ attentionRows.length }} of {{ store.rows.length }} trips need a look
    </span>
  </section>
</template>

<style scoped>
.attention {
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 16px;
  background: var(--panel);
}
.attention__title {
  margin: 0 0 4px;
  font-size: 13px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted);
}
.attention__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.attention__item {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 4px 0;
}
.attention__trip {
  font-weight: 600;
}
.attention__reasons {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.attention__hint {
  display: block;
  margin-top: 6px;
}
</style>
