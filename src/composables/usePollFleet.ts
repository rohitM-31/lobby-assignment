import { onMounted, onUnmounted } from 'vue'

/**
 * Keeps the board fresh by re-running `load` on a timer.
 *
 * T-109: this used to poll every `intervalMs` unconditionally, including
 * while the tab was backgrounded — hitting the feeds every few seconds with
 * nobody looking at the result. Now polling pauses on the Page Visibility
 * API's `visibilitychange` while hidden, and does one immediate refresh +
 * resumes the timer when the tab comes back.
 */
export function usePollFleet(load: () => void, intervalMs = 3000) {
  let timer: number | undefined

  function start() {
    if (timer !== undefined) return
    timer = window.setInterval(load, intervalMs)
  }

  function stop() {
    if (timer !== undefined) {
      window.clearInterval(timer)
      timer = undefined
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stop()
    } else {
      load()
      start()
    }
  }

  onMounted(() => {
    load()
    if (!document.hidden) start()
    document.addEventListener('visibilitychange', handleVisibilityChange)
  })

  onUnmounted(() => {
    stop()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })
}
