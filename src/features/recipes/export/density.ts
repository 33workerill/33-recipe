// Canvas encoders report a browser default (or no density). Set physical
// resolution without re-encoding the pixels or discarding colour profiles.
function insert(bytes: Uint8Array, position: number, data: Uint8Array) {
  const result = new Uint8Array(bytes.length + data.length)
  result.set(bytes.subarray(0, position))
  result.set(data, position)
  result.set(bytes.subarray(position), position + data.length)
  return result
}

function physicalPixels(dpi: number) {
  const chunk = new Uint8Array(21)
  const view = new DataView(chunk.buffer)
  view.setUint32(0, 9)
  chunk.set([112, 72, 89, 115], 4) // pHYs
  const perMetre = Math.round(dpi / 0.0254)
  view.setUint32(8, perMetre)
  view.setUint32(12, perMetre)
  chunk[16] = 1
  let crc = 0xffffffff
  for (const byte of chunk.subarray(4, 17)) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  view.setUint32(17, ~crc)
  return chunk
}

export function setDensity(bytes: Uint8Array, dpi: number) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint16(0) === 0xffd8) {
    const jfif = Uint8Array.of(
      255,
      224,
      0,
      16,
      74,
      70,
      73,
      70,
      0,
      1,
      1,
      1,
      dpi >> 8,
      dpi,
      dpi >> 8,
      dpi,
      0,
      0,
    )
    if (view.getUint16(2) === 0xffe0 && view.getUint32(6) === 0x4a464946) {
      bytes.set(jfif.subarray(11, 16), 13)
      return bytes
    }
    return insert(bytes, 2, jfif)
  }
  const chunk = physicalPixels(dpi)
  for (let i = 33; i + 12 <= bytes.length; i += view.getUint32(i) + 12) {
    const type = view.getUint32(i + 4)
    if (type === 0x70485973) {
      bytes.set(chunk, i)
      return bytes
    }
    if (type === 0x49444154) return insert(bytes, i, chunk)
  }
  throw new Error('Не удалось записать разрешение изображения.')
}
