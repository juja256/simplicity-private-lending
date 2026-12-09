import { type Outline, TAGLINE, WORDMARK } from './outlines'
import Stamp from './Stamp'

const TILT_DEG = -8
const STAMP_WIDTH = 270
const STAMP_HEIGHT = 83
/** How far the stamp's box reaches past the wordmark's right edge, and above its top. */
const STAMP_RIGHT = 112
const STAMP_TOP = 48
/** The wordmark's size in the headers (spec 5.7's top-bar size). */
const HEADER_SIZE = 26

/** An outline drawn at `fontSize` px (the size it was outlined at is 100 units). */
function OutlineSvg({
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
 * The full logo (spec 5.7): LENDING, the frosted stamp over its top-right corner, tilted −8°,
 * and POWERED BY SIMPLICITY beneath. `size` is the wordmark's font size in px; every other length
 * is in proportion to 104. The box includes the tilted stamp, so the lockup centres as it looks.
 *
 * `header` draws the headers' form: LENDING and the stamp alone, named "Confidential Lending",
 * the stamp without its ink texture, which is for large sizes only. Its box leaves out the part of
 * the stamp that rises above the wordmark, so LENDING lines up with the text beside it and the
 * header's padding takes the rise; it keeps the part past the right edge, so nothing beside the
 * logo runs under the stamp.
 */
export default function LogoLockup({
  size = 104,
  header = false,
}: {
  size?: number
  header?: boolean
}) {
  const k = size / 104
  const tilt = (Math.abs(TILT_DEG) * Math.PI) / 180
  // The tilted stamp's bounding box overhangs its untilted box on every side by these.
  const overhangX = (STAMP_WIDTH * Math.cos(tilt) + STAMP_HEIGHT * Math.sin(tilt) - STAMP_WIDTH) / 2
  const overhangY =
    (STAMP_WIDTH * Math.sin(tilt) + STAMP_HEIGHT * Math.cos(tilt) - STAMP_HEIGHT) / 2

  return (
    <span
      role='img'
      aria-label={header ? 'Confidential Lending' : 'Confidential Lending, powered by Simplicity'}
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 0.25 * size,
        paddingTop: header ? 0 : (STAMP_TOP + overhangY) * k,
        paddingRight: (STAMP_RIGHT + overhangX) * k,
      }}
    >
      <span style={{ position: 'relative', display: 'block' }}>
        <OutlineSvg outline={WORDMARK} fontSize={size} color='var(--wordmark)' />
        <span
          style={{
            position: 'absolute',
            right: -STAMP_RIGHT * k,
            top: -STAMP_TOP * k,
            width: STAMP_WIDTH * k,
            height: STAMP_HEIGHT * k,
            transform: `rotate(${TILT_DEG}deg)`,
            borderRadius: 12 * k,
            color: 'var(--private-ink)',
            background: 'var(--stamp-glass)',
            backdropFilter: `blur(${7 * k}px)`,
            WebkitBackdropFilter: `blur(${7 * k}px)`,
            boxShadow: `0 ${12 * k}px ${28 * k}px ${-14 * k}px rgba(15, 34, 51, 0.5)`,
          }}
        >
          <Stamp texture={!header} style={{ width: '100%', height: '100%' }} />
        </span>
      </span>
      {!header && <OutlineSvg outline={TAGLINE} fontSize={size} color='var(--tagline)' />}
    </span>
  )
}

/**
 * The logo of every header (finding D1, logo E): the lockup's header form at the top bars' 26 px,
 * the stamp about 68 × 21 px over the "NG" of LENDING.
 */
export function HeaderLogo() {
  return <LogoLockup size={HEADER_SIZE} header />
}
