import { describe, expect, it } from 'vitest'

import { formatTimeAgo } from './timeAgo'

describe('formatTimeAgo', () => {
  it('writes how long ago, in the words of the canvas', () => {
    const now = Date.UTC(2026, 11, 3, 12)
    expect(formatTimeAgo(now - 30_000, now)).toBe('just now')
    expect(formatTimeAgo(now - 10 * 60_000, now)).toBe('10 minutes ago')
    expect(formatTimeAgo(now - 3 * 3_600_000, now)).toBe('3 hours ago')
    expect(formatTimeAgo(now - 30 * 3_600_000, now)).toBe('yesterday')
    expect(formatTimeAgo(now - 5 * 86_400_000, now)).toBe('5 days ago')
    expect(formatTimeAgo(now - 40 * 86_400_000, now)).toBe('on 24 October 2026')
  })

  it('writes one minute and one hour in the singular', () => {
    const now = Date.UTC(2026, 11, 3, 12)
    expect(formatTimeAgo(now - 60_000, now)).toBe('1 minute ago')
    expect(formatTimeAgo(now - 90 * 60_000, now)).toBe('1 hour ago')
  })

  it('says "just now" for a time ahead of the clock', () => {
    const now = Date.UTC(2026, 11, 3, 12)
    expect(formatTimeAgo(now + 5 * 60_000, now)).toBe('just now')
  })
})
