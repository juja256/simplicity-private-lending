// The indexer's event stream, kept open with a backoff. EventSource reconnects on its own, every
// few seconds, forever: with the indexer down, that is a failed request every few seconds on every
// page, the borrower's included, which no longer need the indexer (their views follow the chain
// tip, `ChainTipWatcher`). Here a failed stream is closed and opened again after a wait that
// doubles up to a cap, and starts over once a stream opens.

/** The part of `EventSource` this needs. */
export interface StreamSource {
  onopen: ((event: Event) => void) | null
  onerror: ((event: Event) => void) | null
  close(): void
}

export interface BackoffOptions {
  /** The wait after the first failure. */
  firstRetryMs: number
  /** The longest wait. */
  maxRetryMs: number
}

/** 3 s, as EventSource's own retry, doubling to 5 minutes. */
export const STREAM_BACKOFF: BackoffOptions = { firstRetryMs: 3_000, maxRetryMs: 300_000 }

/**
 * Opens a stream with `open` and hands it to `listen`; on its failure closes it and opens another
 * after the wait. Returns the stop function: it closes the stream, and no other opens after it.
 */
export function keepSubscribed<S extends StreamSource>(
  open: () => S,
  listen: (source: S) => void,
  { firstRetryMs, maxRetryMs }: BackoffOptions = STREAM_BACKOFF,
): () => void {
  let wait = firstRetryMs
  let stopped = false
  let source: S | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const connect = () => {
    const current = open()
    source = current
    current.onopen = () => {
      wait = firstRetryMs
    }
    current.onerror = () => {
      current.close()
      if (stopped || source !== current) return
      timer = setTimeout(connect, wait)
      wait = Math.min(wait * 2, maxRetryMs)
    }
    listen(current)
  }

  connect()
  return () => {
    stopped = true
    clearTimeout(timer)
    source?.close()
  }
}
