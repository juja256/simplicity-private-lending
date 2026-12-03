// How long ago something happened, in the canvas's words ("3 hours ago", "yesterday"). No imports,
// so pure modules and their tests can use it.
const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS

function count(n: number, unit: string): string {
  return `${n} ${n === 1 ? unit : `${unit}s`} ago`
}

/**
 * The time `thenMs` as seen at `nowMs`, both in milliseconds: "just now" under a minute (and for a
 * time ahead of the clock), then minutes, hours, "yesterday" under two days, days under 30, and
 * the local date after that ("on 24 October 2026").
 */
export function formatTimeAgo(thenMs: number, nowMs: number): string {
  const elapsed = nowMs - thenMs
  if (elapsed < MINUTE_MS) return 'just now'
  if (elapsed < HOUR_MS) return count(Math.floor(elapsed / MINUTE_MS), 'minute')
  if (elapsed < DAY_MS) return count(Math.floor(elapsed / HOUR_MS), 'hour')
  if (elapsed < 2 * DAY_MS) return 'yesterday'
  if (elapsed < 30 * DAY_MS) return count(Math.floor(elapsed / DAY_MS), 'day')
  const date = new Date(thenMs).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return `on ${date}`
}
