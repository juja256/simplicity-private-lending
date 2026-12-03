// The app icon and favicon (spec 5.7): a heavy L in the private colour inside a stamp frame,
// tilted −8°. At 16 px it is a private-colour square with a white L, since a frame cannot be read
// there. Literal colours: the icon is drawn outside the page, where no token exists.
import { ICON_L } from '../../src/components/brand/outlines'

const PRIVATE = '#2450D6'
const WHITE = '#FFFFFF'
const TILT_DEG = -8

const n = (value: number) => Number(value.toFixed(3)).toString()

/** ICON_L at `height`, its ink box centred on (`cx`, `cy`). */
function letterL(height: number, cx: number, cy: number, fill: string): string {
  const scale = height / ICON_L.height
  const x = cx - (ICON_L.width * scale) / 2
  const y = cy - height / 2
  return `<path transform="translate(${n(x)} ${n(y)}) scale(${n(scale)})" d="${ICON_L.d}" fill="${fill}"/>`
}

/** A rounded square whose outer edge is `inset` inside a `side` square at `origin`, with a `width` border. */
function frame(
  origin: number,
  side: number,
  inset: number,
  width: number,
  radius: number,
  fill: string,
) {
  const at = origin + inset + width / 2
  const extent = side - 2 * inset - width
  return `<rect x="${n(at)}" y="${n(at)}" width="${n(extent)}" height="${n(extent)}" rx="${n(radius - width / 2)}" fill="${fill}" stroke="${PRIVATE}" stroke-width="${n(width)}"/>`
}

/** The icon at `size` px, as an SVG document. */
export function appIcon(size: 16 | 32 | 512): string {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`
  const centre = size / 2

  if (size === 16) {
    return (
      open +
      `<rect width="16" height="16" rx="4" fill="${PRIVATE}"/>` +
      letterL(0.55 * size, centre, centre, WHITE) +
      '</svg>'
    )
  }

  // The tilted frame's side, so that its corners stay inside the icon.
  const tilt = (Math.abs(TILT_DEG) * Math.PI) / 180
  const side = size / (Math.cos(tilt) + Math.sin(tilt))
  const origin = centre - side / 2
  const unit = side / (size === 32 ? 32 : 112)
  const borders =
    size === 32
      ? frame(origin, side, 0, 2 * unit, 8 * unit, WHITE)
      : frame(origin, side, 0, 8 * unit, 26 * unit, WHITE) +
        frame(origin, side, 13 * unit, 2 * unit, 13 * unit, 'none')

  return (
    open +
    `<g transform="rotate(${TILT_DEG} ${centre} ${centre})">` +
    borders +
    letterL(0.43 * side, centre, centre, PRIVATE) +
    '</g></svg>'
  )
}
