import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { keepSubscribed, type StreamSource } from './keepSubscribed'

/** A stream the test opens and fails by hand. */
class FakeSource implements StreamSource {
  onopen: ((event: Event) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  closed = false
  close() {
    this.closed = true
  }
}

function sources() {
  const opened: FakeSource[] = []
  const open = () => {
    const source = new FakeSource()
    opened.push(source)
    return source
  }
  return { opened, open }
}

describe('keepSubscribed', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('opens again after a failure, waiting twice as long each time', () => {
    const { opened, open } = sources()
    keepSubscribed(open, () => {}, { firstRetryMs: 1_000, maxRetryMs: 60_000 })

    opened[0].onerror?.(new Event('error'))
    expect(opened[0].closed).toBe(true)
    vi.advanceTimersByTime(999)
    expect(opened).toHaveLength(1)
    vi.advanceTimersByTime(1)
    expect(opened).toHaveLength(2)

    opened[1].onerror?.(new Event('error'))
    vi.advanceTimersByTime(1_999)
    expect(opened).toHaveLength(2)
    vi.advanceTimersByTime(1)
    expect(opened).toHaveLength(3)
  })

  it('never waits longer than the cap', () => {
    const { opened, open } = sources()
    keepSubscribed(open, () => {}, { firstRetryMs: 1_000, maxRetryMs: 3_000 })

    for (const wait of [1_000, 2_000, 3_000, 3_000]) {
      opened[opened.length - 1].onerror?.(new Event('error'))
      const before = opened.length
      vi.advanceTimersByTime(wait)
      expect(opened).toHaveLength(before + 1)
    }
  })

  it('waits the first delay again once a stream has opened', () => {
    const { opened, open } = sources()
    keepSubscribed(open, () => {}, { firstRetryMs: 1_000, maxRetryMs: 60_000 })

    opened[0].onerror?.(new Event('error'))
    vi.advanceTimersByTime(1_000)
    opened[1].onerror?.(new Event('error'))
    vi.advanceTimersByTime(2_000)
    opened[2].onopen?.(new Event('open'))
    opened[2].onerror?.(new Event('error'))
    vi.advanceTimersByTime(1_000)

    expect(opened).toHaveLength(4)
  })

  it('hands each stream to the listener as it opens', () => {
    const { opened, open } = sources()
    const listened: StreamSource[] = []
    keepSubscribed(open, source => listened.push(source), {
      firstRetryMs: 1_000,
      maxRetryMs: 60_000,
    })

    opened[0].onerror?.(new Event('error'))
    vi.advanceTimersByTime(1_000)

    expect(listened).toEqual(opened)
  })

  it('stops: closes the stream and opens no other', () => {
    const { opened, open } = sources()
    const stop = keepSubscribed(open, () => {}, { firstRetryMs: 1_000, maxRetryMs: 60_000 })

    opened[0].onerror?.(new Event('error'))
    stop()
    vi.advanceTimersByTime(10_000)

    expect(opened).toHaveLength(1)
    expect(opened[0].closed).toBe(true)
  })
})
