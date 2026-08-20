import { defineStore } from 'pinia'
import type { ReconciledTrip } from '../domain/models'

interface State {
  rows: ReconciledTrip[]
  selectedTripId: string | null
}

export const useFleetStore = defineStore('fleet', {
  state: (): State => ({
    rows: [],
    selectedTripId: null,
  }),
  getters: {
    // earliest ETA first
    sortedRows(state): ReconciledTrip[] {
      return state.rows.sort((a, b) => (a.etaIso < b.etaIso ? -1 : 1))
    },
    selected(state): ReconciledTrip | null {
      return state.rows.find((r) => r.tripId === state.selectedTripId) ?? null
    },
  },
  actions: {
    setRows(rows: ReconciledTrip[]) {
      this.rows = rows
    },
    select(tripId: string) {
      this.selectedTripId = tripId
    },
    clearSelection() {
      this.selectedTripId = null
    },
  },
})
