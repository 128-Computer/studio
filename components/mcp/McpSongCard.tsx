'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useMemo, useState} from 'react'
import {Toaster} from 'sonner'
import {useWindows} from '../../lib/extensions/pluginUi'
import {useTrackAnalysis} from '../arrange/useTrackAnalysis'
import VisualView from '../arrange/VisualView'
import CodeView from '../code/CodeView'
import {PluginRackProvider, PluginWindows} from '../plugins/Rack'
import {SongTransfers} from '../studio/SongDrag'
import {Button, ContextMenuHost} from '../ui'
import McpHeader from './McpHeader'
import {useMcpSong} from './useMcpSong'
import styles from './McpCards.module.css'

export default function McpSongCard() {
  const s = useMcpSong()
  const [splitHeight, setSplitHeight] = useState(224)
  const [dragging, setDragging] = useState(false)
  const [automation, setAutomation] = useState(false)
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
    s.reportHeight(pluginWindows.length > 0 ? 630 : 570)
  }, [pluginWindows.length, s.reportHeight])

  const api = useMemo(() => ({
    meta: s.meta,
    tracks: s.tracks,
    songs: [],
    code: s.code,
    slug: s.slug,
    open: async () => {},
    run: () => s.run(),
    revert: s.revert,
    save: s.openInStudio,
    setBpm: () => {},
    toggleLoop: () => {},
    say: () => {},
    copy: () => navigator.clipboard.writeText(s.code),
  }), [s.meta, s.tracks, s.code, s.slug, s.run, s.revert, s.openInStudio])

  function startDrag(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    const y0 = e.clientY
    const h0 = splitHeight
    setDragging(true)
    const move = (ev: PointerEvent) => {
      setSplitHeight(Math.max(132, Math.min(360, Math.round(h0 + (ev.clientY - y0)))))
    }
    const up = () => {
      setDragging(false)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div className={styles.card} data-theme={s.theme} data-mcp-card="song">
      <SongTransfers copy={() => {}} guest={true}>
        <PluginRackProvider code={s.code} setCode={s.setCode} onLive={s.onLive} tracks={s.tracks} evaluated={s.evaluated != null}>
          <McpHeader
            meta={s.meta}
            eng={s.eng}
            dirty={s.dirty}
            edited={s.edited}
            onRun={() => void s.run()}
            onRevert={s.revert}
            onOpen={() => void s.openInStudio()}
          />
          <div className={styles.songBody}>
            {s.error && (
              <div className="banner error">
                <pre>{String(s.error.message ?? s.error)}</pre>
                <span className="grow"/>
                {s.edited && <Button variant="quiet" onPress={s.revert}>Reset</Button>}
              </div>
            )}
            <div className={styles.arrangePane} style={{height: splitHeight}}>
              <VisualView
                tourTrack={null}
                meta={s.meta}
                analysis={analysis}
                automation={automation}
                setAutomation={setAutomation}
                tracks={s.tracks}
                eng={s.eng}
                evaluated={s.evaluated}
                selected={s.selected}
                onSelect={s.onSelect}
                code={s.code}
                setCode={s.setCode}
                live={s.live}
                onRun={() => void s.run()}
                onLive={s.onLive}
                slug={s.slug}
                edit={null}
                cursor={null}
                actions={s.actions}
              />
            </div>
            <div
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize tracks and code"
              data-dragging={dragging}
              className={styles.splitHandle}
              onPointerDown={startDrag}
            />
            <div className={styles.codePane}>
              <CodeView
                flash={null}
                code={s.code}
                setCode={s.setCode}
                tracks={s.tracks}
                actions={s.actions}
                live={s.live}
                eng={s.eng}
                selected={s.selected}
                onSelect={s.onSelect}
                onRun={() => void s.run()}
                onLive={s.onLive}
                terminal={false}
                onTerminal={() => {}}
                terminalFocus={0}
                api={api}
              />
            </div>
          </div>
          <PluginWindows song={s.slug}/>
        </PluginRackProvider>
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
