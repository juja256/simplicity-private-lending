import { type Outline, WORDMARK } from './outlines'
import Stamp from './Stamp'

/** An outline drawn at `fontSize` px (the size it was outlined at is 100 units). */
export function OutlineSvg({
  outline,
  fontSize,
  color,
}: {
  outline: Outline
  fontSize: number
  color: string
}) {
  const scale = fontSize / 100
  return (
    <svg
      viewBox={`0 0 ${outline.width} ${outline.height}`}
      width={outline.width * scale}
      height={outline.height * scale}
      aria-hidden='true'
      focusable='false'
      style={{ display: 'block', flex: 'none', fill: color }}
    >
      <path d={outline.d} />
    </svg>
  )
}

/**
 * The top-bar logo (spec 5.7): LENDING at 26 px with the stamp beside it, 92 px wide, tilted −6°,
 * without texture and without overlap.
 */
export default function Logo({ className }: { className?: string }) {
  return (
    <span
      role='img'
      aria-label='Confidential Lending'
      className={className}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}
    >
      <OutlineSvg outline={WORDMARK} fontSize={26} color='var(--wordmark)' />
      <span
        style={{
          display: 'block',
          flex: 'none',
          width: 92,
          height: 28,
          color: 'var(--private-ink)',
          background: 'var(--stamp-glass)',
          borderRadius: 6,
          transform: 'rotate(-6deg)',
        }}
      >
        <Stamp style={{ width: '100%', height: '100%' }} />
      </span>
    </span>
  )
}
