// SPDX-License-Identifier: AGPL-3.0-or-later
// A deliberately narrow ZIP profile for Studio projects. Store already encoded
// audio as Blob slices so a project never needs a song-sized ArrayBuffer.
export type Entry = {path: string, blob: Blob}
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', {fatal: true})
const MAX_ENTRIES = 2048
const MAX_SIZE = 504 * 1024 * 1024
const crcTable = Uint32Array.from({length: 256}, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0)
  return n
})

async function crc32(blob: Blob) {
  let crc = -1
  const step = 1024 * 1024
  for (let at = 0; at < blob.size; at += step) {
    const chunk = new Uint8Array(await blob.slice(at, at + step).arrayBuffer())
    for (let i = 0; i < chunk.length; i++) crc = (crc >>> 8) ^ crcTable[(crc ^ chunk[i]) & 255]
  }
  return (crc ^ -1) >>> 0
}

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error('Invalid or damaged project. Choose the original ZIP exported by 128.computer.')
}
function checkCount(n: number) {
  if (n > MAX_ENTRIES) throw new Error('A project can include up to 2,046 audio files.')
  check(n >= 2)
}
function header(path: string, bytes: number, crc: number, offset?: number) {
  const central = offset !== undefined
  const name = encoder.encode(path)
  const start = central ? 46 : 30
  const h = new DataView(new ArrayBuffer(start + name.length))
  h.setUint32(0, central ? 0x02014b50 : 0x04034b50, true)
  if (central) {
    h.setUint16(4, 20, true)
    h.setUint32(42, offset, true)
  }
  const base = central ? 6 : 4
  h.setUint16(base, 20, true)
  h.setUint16(base + 8, 33, true) // 1980-01-01
  h.setUint32(base + 10, crc, true)
  h.setUint32(base + 14, bytes, true)
  h.setUint32(base + 18, bytes, true)
  h.setUint16(base + 22, name.length, true)
  new Uint8Array(h.buffer, start).set(name)
  return h
}

export async function storeZip(entries: Entry[]) {
  checkCount(entries.length)
  const parts: BlobPart[] = [], directory: BlobPart[] = []
  let offset = 0, size = 0
  for (const {path, blob} of entries) {
    check(/^[a-z0-9_/-]+\.[a-z0-9]+$/.test(path) && !path.startsWith('/') && path.length <= 160)
    const crc = await crc32(blob)
    const local = header(path, blob.size, crc)
    const record = header(path, blob.size, crc, offset)
    parts.push(local, blob)
    directory.push(record)
    offset += local.byteLength + blob.size
    size += record.byteLength
    check(offset + size + 22 <= MAX_SIZE)
  }
  const end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true)
  end.setUint16(8, entries.length, true)
  end.setUint16(10, entries.length, true)
  end.setUint32(12, size, true)
  end.setUint32(16, offset, true)
  return new Blob([...parts, ...directory, end], {type: 'application/zip'})
}

// Read only our single-disk, uncompressed format. No extraction to a filesystem,
// links, extra fields, encryption or expansion of untrusted compressed data.
export async function readZip(zip: Blob) {
  check(zip.size >= 22 && zip.size <= MAX_SIZE)
  const read = async (at: number, n: number) => new DataView(await zip.slice(at, at + n).arrayBuffer())
  const end = await read(zip.size - 22, 22)
  check(end.getUint32(0, true) === 0x06054b50 && !end.getUint32(4, true) && !end.getUint16(20, true))
  const count = end.getUint16(10, true), start = end.getUint32(16, true), size = end.getUint32(12, true)
  checkCount(count)
  check(count === end.getUint16(8, true) && size <= count * 206 && start + size + 22 === zip.size)
  const dir = await read(start, size)
  const entries = new Map<string, Blob>()
  let offset = 0, cursor = 0
  for (let i = 0; i < count; i++) {
    check(cursor + 46 <= size)
    const n = dir.getUint16(cursor + 28, true), bytes = dir.getUint32(cursor + 24, true)
    const crc = dir.getUint32(cursor + 16, true)
    check(n <= 160 && cursor + 46 + n <= size && offset + 30 + n + bytes <= start)
    const path = decoder.decode(new Uint8Array(dir.buffer, cursor + 46, n))
    check(!entries.has(path) && /^[a-z0-9_/-]+\.[a-z0-9]+$/.test(path) && !path.startsWith('/'))
    const local = await read(offset, 30 + n)
    const matches = (a: DataView, b: DataView, at: number) =>
      new Uint8Array(a.buffer).every((v, j) => v === b.getUint8(at + j))
    check(matches(header(path, bytes, crc, offset), dir, cursor) && matches(header(path, bytes, crc), local, 0))
    offset += local.byteLength
    const blob = zip.slice(offset, offset + bytes)
    check(await crc32(blob) === crc)
    entries.set(path, blob)
    offset += bytes
    cursor += 46 + n
  }
  check(cursor === size && offset === start)
  return entries
}
