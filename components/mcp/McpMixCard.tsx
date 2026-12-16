'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import dynamic from 'next/dynamic'
import {Toaster} from 'sonner'
import {useWindows} from '../../lib/extensions/pluginUi'
import {useTrackAnalysis} from '../arrange/useTrackAnalysis'
import MixView from '../mixer/MixView'
import {PluginRackProvider, PluginWindows} from '../plugins/Rack'
import {SongTransfers} from '../studio/SongDrag'
import {Button, ContextMenuHost} from '../ui'
import McpHeader from './McpHeader'
import {useMcpSong} from './useMcpSong'
import styles from './McpCards.module.css'

const MasterSheet = dynamic(() => import('../mixer/MasterSheet'))

export default function McpMixCard() {
  const s = useMcpSong()
  const [masterOpen, setMasterOpen] = useState(false)
  const bodyRef = useRef<HTMLDivElement>(null)
  const pluginWindows = useWindows()

  const analysis = useTrackAnalysis({
    slug: s.slug,
    code: s.code,
    meta: s.meta,
    tracks: s.tracks,
    evaluated: s.evaluated,
    enabled: true,
  })

  useEffect(() => {
    const el = bodyRef.current
    const minH = masterOpen || pluginWindows.length > 0 ? 640 : 580
    if (!el || typeof ResizeObserver === 'undefined') {
      s.reportHeight(minH)
      return
    }
    const measure = () => {
      const strips = el.querySelector('.strips') as HTMLElement | null
      const note = el.querySelector('.mixNote') as HTMLElement | null
      const bannerH = (el.querySelector('.banner') as HTMLElement | null)?.offsetHeight ?? 0
      const stripsH = strips ? (parseFloat(getComputedStyle(strips).minHeight) || 496) : 496
      const noteH = note?.offsetHeight ?? 38
      const contentH = stripsH + noteH + bannerH + 50
      s.reportHeight(Math.min(680, Math.max(minH, Math.ceil(contentH))))
    }
    measure()
    let raf = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    })
    ro.observe(el)
    const note = el.querySelector('.mixNote')
    if (note) ro.observe(note)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [masterOpen, pluginWindows.length, s.error, s.reportHeight])

  return (
    <div className={styles.card} data-theme={s.theme} data-mcp-card="mix">
      <SongTransfers copy={() => {}} guest={true}>
        <PluginRackProvider code={s.code} setCode={s.setCode} onLive={s.onLive} tracks={s.tracks} evaluated={s.evaluated != null}>
          <McpHeader
            meta={s.meta}
            title={`${s.meta.title || 'Song'} · Mix`}
            eng={s.eng}
            dirty={s.dirty}
            edited={s.edited}
            onRun={() => void s.run()}
            onRevert={s.revert}
            onOpen={() => void s.openInStudio()}
          />
          <div ref={bodyRef} className={styles.mixBody}>
            {s.error && (
              <div className="banner error">
                <pre>{String(s.error.message ?? s.error)}</pre>
                <span className="grow"/>
                {s.edited && <Button variant="quiet" onPress={s.revert}>Reset</Button>}
              </div>
            )}
            <MixView
              onMaster={async () => {
                if ((s.live && s.evaluated === s.code) || await s.run(s.code)) setMasterOpen(true)
              }}
              analysis={analysis}
              tracks={s.tracks}
              eng={s.eng}
              code={s.code}
              evaluated={s.evaluated}
              selected={s.selected}
              onSelect={s.onSelect}
              actions={s.actions}
            />
          </div>
          <PluginWindows song={s.slug}/>
        </PluginRackProvider>

        {masterOpen && (
          <MasterSheet
            key={s.slug}
            code={s.code}
            song={s.meta}
            eng={s.eng}
            onClose={() => setMasterOpen(false)}
            onApply={(next: string) => s.applyCode(next, {done: 'Master updated', undo: true})}
          />
        )}
        <ContextMenuHost/>
        <Toaster
          position="bottom-right"
          visibleToasts={2}
          gap={6}
          toastOptions={{
            unstyled: true,
            classNames: {
              toast: 'sToast',
              title: 'sTitle',
              description: 'sDesc',
              actionButton: 'sAction',
              cancelButton: 'sAction sCancel',
              error: 'sError',
              warning: 'sWarning',
              success: 'sSuccess',
            },
          }}
        />
      </SongTransfers>
    </div>
  )
}
