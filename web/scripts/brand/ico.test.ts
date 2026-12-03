import { describe, expect, it } from 'vitest'

import { encodeIco } from './ico'

describe('encodeIco', () => {
  const a = Uint8Array.from([1, 2, 3, 4, 5])
  const b = Uint8Array.from([6, 7, 8])
  const ico = encodeIco([
    { size: 16, png: a },
    { size: 32, png: b },
  ])
  const view = new DataView(ico.buffer, ico.byteOffset, ico.byteLength)

  it('writes the header: reserved, type 1 (icon), two images', () => {
    expect([...ico.slice(0, 6)]).toEqual([0, 0, 1, 0, 2, 0])
  })

  it('describes each image: size, one plane, 32 bits, its length and offset', () => {
    // entry 1
    expect(ico[6]).toBe(16)
    expect(ico[7]).toBe(16)
    expect(view.getUint16(6 + 4, true)).toBe(1)
    expect(view.getUint16(6 + 6, true)).toBe(32)
    expect(view.getUint32(6 + 8, true)).toBe(a.length)
    expect(view.getUint32(6 + 12, true)).toBe(6 + 2 * 16)
    // entry 2
    expect(ico[22]).toBe(32)
    expect(ico[23]).toBe(32)
    expect(view.getUint32(22 + 8, true)).toBe(b.length)
    expect(view.getUint32(22 + 12, true)).toBe(6 + 32 + a.length)
  })

  it('carries the PNGs after the directory, in order', () => {
    expect([...ico.slice(38)]).toEqual([...a, ...b])
  })

  it('writes a size of 256 or more as 0', () => {
    const large = encodeIco([{ size: 256, png: a }])
    expect(large[6]).toBe(0)
    expect(large[7]).toBe(0)
  })
})
