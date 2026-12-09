import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { watchTip } from './watchTip'

/** A tip source answering `answers` in turn, then failing. */
function tips(...answers: (number | Error)[]) {
  return vi.fn(async (): Promise<number> => {
    const next = answers.shift()
    if (next === undefined) throw new Error('no more tips')
    if (next instanceof Error) throw next
    return next
  })
}

describe('watchTip', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('calls back once per new height', async () => {
    const seen: number[] = []

    const stop = watchTip(tips(5, 5, 6), height => seen.push(height), 1_000)
    await vi.advanceTimersByTimeAsync(2_000)
    stop()

    expect(seen).toEqual([5, 6])
  })

  it('skips a failed poll', async () => {
    const seen: number[] = []

    const stop = watchTip(
      tips(5, new Error('esplora is down'), 6),
      height => seen.push(height),
      1_000,
    )
    await vi.advanceTimersByTimeAsync(2_000)
    stop()

    expect(seen).toEqual([5, 6])
  })

  it('stops', async () => {
    const fetchTip = tips(5, 6, 7)

    const stop = watchTip(fetchTip, () => {}, 1_000)
    await vi.advanceTimersByTimeAsync(0)
    stop()
    await vi.advanceTimersByTimeAsync(5_000)

    expect(fetchTip).toHaveBeenCalledTimes(1)
  })
})
