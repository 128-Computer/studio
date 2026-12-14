'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useState} from 'react'
import dynamic from 'next/dynamic'

const DemoPlayer = dynamic(() => import('../../components/plugins/DemoPlayer'))

export default function RenderTarget() {
  const [demo, setDemo] = useState('')
  const [status, setStatus] = useState('Loading…')
  useEffect(() => {
    if (window.frameElement && location.hash.startsWith('#demo=')) {
      setDemo(location.hash.slice(6))
      return
    }
    import('../../lib/audio/render').then(({renderSong}) => {
      window.render128 = async ({slug, code, pcm = true, ...opts}) => {
        code ??= await fetch('/songs/' + slug + '.js', {cache: 'no-store'}).then(r => {
          if (!r.ok) throw new Error('No song called ' + slug)
          return r.text()
        })
        setStatus('Rendering ' + slug)
        const toB64 = f32 => {
          const bytes = new Uint8Array(f32.buffer)
          let s = ''
          for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
          return btoa(s)
        }
        const result = await renderSong(code, {
          ...opts,
          onChunk: pcm ? f32 => window.__pcm(toB64(f32)) : opts.onChunk,
          onProgress: (done, total) => window.__progress?.(done, total),
        })
        setStatus('Done')
        return result
      }
      setStatus('Ready')
      window.__renderReady = true
      if (parent !== window) parent.postMessage('128-render-ready', location.origin)
    })
  }, [])
  if (demo) return <DemoPlayer id={demo}/>
  return <main style={{font: '13px -apple-system, system-ui', padding: 24, color: 'var(--label)'}}>128.computer render target · {status}</main>
}
