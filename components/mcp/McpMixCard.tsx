'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useState} from 'react'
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
    s.reportHeight(masterOpen || pluginWindows.length > 0 ? 620 : 540)
  }, [masterOpen, pluginWindows.length, s.reportHeight])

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
          <div className={styles.mixBody}>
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
