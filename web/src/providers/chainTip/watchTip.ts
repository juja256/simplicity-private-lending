// The chain tip, polled from Esplora: what keeps the borrower's views live without the app's
// indexer, whose `block_indexed` events refresh them only while it runs.

/** How often the tip is read: about every other Liquid block. */
export const TIP_POLL_MS = 30_000

/**
 * Polls `fetchTip` at once, then `intervalMs` after each poll settles (polls never overlap), and
 * calls `onNewTip` with each height that differs from the last one seen. A failed poll is
 * skipped. Returns the stop function: no poll starts, and no callback runs, after it.
 */
export function watchTip(
  fetchTip: () => Promise<number>,
  onNewTip: (height: number) => void,
  intervalMs: number = TIP_POLL_MS,
): () => void {
  let stopped = false
  let last: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const poll = async () => {
    try {
      const height = await fetchTip()
      if (!stopped && height !== last) {
        last = height
        onNewTip(height)
      }
    } catch {
      // The next poll tries again.
    }
    if (!stopped) timer = setTimeout(() => void poll(), intervalMs)
  }

  void poll()
  return () => {
    stopped = true
    clearTimeout(timer)
  }
}
