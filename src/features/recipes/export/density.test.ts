import { describe, it, expect } from 'vitest'
import { setDensity } from './density'

describe('physical image resolution', () => {
  it('inserts a single PNG pHYs chunk and updates it in place', () => {
    const png = new Uint8Array(45)
    png.set([73, 68, 65, 84], 37)
    const first = setDensity(png, 150)
    const second = setDensity(first, 300)
    expect(second.length).toBe(66)
    expect([...second.slice(37, 41)]).toEqual([112, 72, 89, 115])
    const data = new DataView(second.buffer)
    expect(data.getUint32(41)).toBe(11811)
    expect(data.getUint32(45)).toBe(11811)
    expect(data.getUint8(49)).toBe(1)
    expect([...second.slice(58, 62)]).toEqual([73, 68, 65, 84])
  })
  it('inserts JFIF before the image and preserves existing data when changing DPI', () => {
    const jpeg = Uint8Array.of(255, 216, 255, 225, 0, 4, 65, 66, 255, 217)
    const first = setDensity(jpeg, 96)
    expect([...first.slice(13, 18)]).toEqual([1, 0, 96, 0, 96])
    const updated = setDensity(first, 300)
    expect([...updated.slice(13, 18)]).toEqual([1, 1, 44, 1, 44])
    expect(updated.slice(20)).toEqual(jpeg.slice(2))
  })
})
