/**
 * An ICO file holding PNG images: a 6-byte header, a 16-byte entry per image, then the PNGs in
 * order. A size of 256 or more is written as 0, as the format requires.
 */
export function encodeIco(images: { size: number; png: Uint8Array }[]): Uint8Array {
  const directory = 6 + 16 * images.length
  const total = directory + images.reduce((sum, { png }) => sum + png.length, 0)
  const ico = new Uint8Array(total)
  const view = new DataView(ico.buffer)

  view.setUint16(0, 0, true)
  view.setUint16(2, 1, true)
  view.setUint16(4, images.length, true)

  let offset = directory
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i
    const side = size >= 256 ? 0 : size
    ico[entry] = side
    ico[entry + 1] = side
    ico[entry + 2] = 0 // no palette
    ico[entry + 3] = 0
    view.setUint16(entry + 4, 1, true) // planes
    view.setUint16(entry + 6, 32, true) // bits per pixel
    view.setUint32(entry + 8, png.length, true)
    view.setUint32(entry + 12, offset, true)
    ico.set(png, offset)
    offset += png.length
  })
  return ico
}
