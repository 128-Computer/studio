'use client'
import {withFrom} from './song/attribution'
import {renderSources} from './storage/folder'
// Getting a song out: the code as a .js file, or the audio as WAV or MP3 rendered
// offline in a hidden /render page (its own audio context, so live playback
// in the studio is untouched).

export function downloadBlob(blob, name) {
  const a = Object.assign(document.createElement('a'), {href: URL.createObjectURL(blob), download: name})
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
}

export const downloadCode = (code: string, slug: string, url?: string) => downloadBlob(new Blob([url ? withFrom(code, url) : code], {type: 'text/javascript'}), slug + '.js')

export async function renderWav(code: string, {onProgress, ...options}: {
  onProgress?: (fraction: number) => void, from?: number, to?: number, tail?: number, signal?: AbortSignal, tracks?: string[],
} = {}) {
  const chunks: Blob[] = []
  const result = await renderInFrame(code, async samples => {
    // Encode as chunks arrive and release the floats before the next chunk.
    const pcm = new DataView(new ArrayBuffer(samples.length * 2))
    for (let i = 0; i < samples.length; i++) pcm.setInt16(i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true)
    chunks.push(new Blob([pcm]))
    await new Promise(resolve => setTimeout(resolve, 0))
  }, onProgress, options)
  return wav(chunks, result.sampleRate)
}

// Encode in blocks instead of retaining a second song-sized PCM buffer.
export async function renderMp3(code: string, {onProgress, ...options}: {
  onProgress?: (fraction: number) => void, from?: number, to?: number, tail?: number, signal?: AbortSignal, tracks?: string[], sampleRate?: number,
} = {}) {
  const {Mp3Encoder} = await import('@breezystack/lamejs')
  const rate = options.sampleRate ?? 44100
  const encoder = new Mp3Encoder(2, rate, 192)
  const out: BlobPart[] = []
  const left = new Int16Array(1152 * 16), right = new Int16Array(left.length)
  await renderInFrame(code, async chunk => {
    for (let i = 0; i < chunk.length;) {
      const n = Math.min(left.length, (chunk.length - i) / 2)
      for (let k = 0; k < n; k++) {
        left[k] = Math.max(-1, Math.min(1, chunk[i++])) * 32767
        right[k] = Math.max(-1, Math.min(1, chunk[i++])) * 32767
      }
      out.push(encoder.encodeBuffer(left.subarray(0, n), right.subarray(0, n)).slice())
      await new Promise(resolve => setTimeout(resolve, 0))
    }
  }, p => onProgress?.(p * .85), options)
  out.push(encoder.flush().slice())
  onProgress?.(1)
  return new Blob(out, {type: 'audio/mpeg'})
}

// A same-origin frame can pass float buffers directly. Only the CLI needs base64.
export async function renderInFrame(code: string, onChunk?: (samples: Float32Array) => void, onProgress?: (fraction: number) => void,
  options: {onNote?: import('./contracts').RenderOptions['onNote'], compareMaster?: import('./audio/masterFx').Master | false, mix?: import('./contracts').Mix, from?: number, to?: number, tail?: number, tracks?: string[], capture?: 'post' | 'pre', sampleRate?: number, signal?: AbortSignal} = {}) {
  const {signal, ...range} = options
  signal?.throwIfAborted()
  const frame = Object.assign(document.createElement('iframe'), {src: '/render', title: 'render', hidden: true})
  let cancel: () => void
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    signal?.addEventListener('abort', cancel, {once: true})
  })
  let clear: () => void
  try {
    const readyFrame = new Promise<Window>((resolve, reject) => {
      clear = () => { clearTimeout(timeout); window.removeEventListener('message', ready) }
      const ready = (event: MessageEvent) => {
        if (event.source !== frame.contentWindow || event.origin !== location.origin || event.data !== '128-render-ready') return
        clear()
        resolve(frame.contentWindow)
      }
      const timeout = setTimeout(() => { clear(); reject(new Error('The renderer did not start')) }, 30000)
      window.addEventListener('message', ready)
      document.body.append(frame)
    })
    const win = await Promise.race([readyFrame, cancelled])
    win.__progress = (done, total) => onProgress?.(done / total)
    return await Promise.race([cancelled, win.render128({slug: 'export', code, folder: renderSources(), sampleRate: 44100, pcm: false, onChunk, measure: !onChunk, ...range})])
  } finally {
    signal?.removeEventListener('abort', cancel)
    clear?.()
    frame.remove()
  }
}

// Prefix encoded PCM blobs with a WAV header without copying the full mix.
function wav(chunks: Blob[], rate: number) {
  const bytes = chunks.reduce((a, c) => a + c.size, 0)
  const buf = new ArrayBuffer(44), v = new DataView(buf)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); str(8, 'WAVE'); str(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true)
  str(36, 'data'); v.setUint32(40, bytes, true)
  return new Blob([buf, ...chunks], {type: 'audio/wav'})
}
