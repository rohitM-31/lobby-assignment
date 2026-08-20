<script setup lang="ts">
const props = defineProps<{ status: string }>()

const LABELS: Record<string, string> = {
  assigned: 'Assigned',
  started: 'Started',
  at_pickup: 'At pickup',
  loaded: 'Loaded',
  in_transit: 'In transit',
  at_drop: 'At drop',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  // T-101: an unrecognized Dispatch status used to render with no label and
  // no colour at all ("blank"). Give it an honest, visible label instead.
  unknown: 'Unrecognised',
}

const COLORS: Record<string, string> = {
  assigned: 'var(--muted)',
  started: 'var(--muted)',
  at_pickup: 'var(--muted)',
  loaded: 'var(--muted)',
  in_transit: 'var(--info)',
  at_drop: 'var(--info)',
  delivered: 'var(--ok)',
  cancelled: 'var(--bad)',
  unknown: 'var(--warn)',
}
</script>

<template>
  <span class="badge" :style="{ color: COLORS[props.status], borderColor: COLORS[props.status] }">
    {{ LABELS[props.status] }}
  </span>
</template>
