'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useMemo, useRef} from 'react'
import {bundledPlugins} from '../../lib/extensions/pluginCatalog'
import {pluginDemo} from '../../lib/extensions/pluginDemo'
import {togglePluginCall} from '../../lib/extensions/pluginEdits'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {lineOf} from '../../lib/song/parse'
import Editor from '../code/Editor'
import PluginFace from '../plugins/Face'
import {Button, SegmentedControl} from '../ui'
import McpHeader from './McpHeader'
import {useMcpSong} from './useMcpSong'
import styles from './McpCards.module.css'

const DEFAULT_TAPE = (() => {
  const m = bundledPlugins().find(p => p.id === 'tape') ?? bundledPlugins()[0]
  return (m && pluginDemo(m)?.code) || `// @title Electric keys\n// @uses tape\n// @bpm 112\n// @bars 2\nsetcpm(112/4)\n\n// Electric keys\npart: note("<[c4,e4,g4] [a3,c4,e4]>").s("triangle").tape({drive: .2, wow: .55, age: .3}).gain(.24)\n`
})()

export default function McpPluginCard() {
  const s = useMcpSong(DEFAULT_TAPE, 'tape')
  const bodyRef = useRef<HTMLDivElement>(null)
  const plugins = useMemo(() => bundledPlugins(), [])

  // Observe natural intrinsic height of the hardware face + patch code body (+ 48px header)
  useEffect(() => {
    const el = bodyRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let raf = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const contentH = el.scrollHeight + 50
        if (contentH > 140) s.reportHeight(Math.min(580, Math.max(260, contentH)))
      })
    })
    ro.observe(el)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [s.reportHeight])

  const active = useMemo(() => {
    const preferred = plugins.find(p => p.id === s.pluginId)
    const candidates = preferred ? [preferred, ...plugins.filter(p => p.id !== preferred.id)] : plugins
    for (const track of s.tracks) {
      const slice = s.code.slice(track.start, track.end)
      const found = unitsIn(slice, candidates)
      if (found.length > 0) {
        const unit = found.find(u => u.plugin.id === preferred?.id) ?? found[0]
        return {track, unit, plugin: unit.plugin}
      }
    }
    return {track: s.tracks[0] ?? null, unit: null, plugin: preferred ?? plugins[0]}
  }, [plugins, s.pluginId, s.tracks, s.code])

  const demo = useMemo(() => active.plugin ? pluginDemo(active.plugin) : null, [active.plugin])
  const isEffect = active.unit
    ? !(active.plugin?.instruments ?? []).includes(active.unit.fn)
    : Boolean(demo?.effect)

  function updateCode(next: string) {
    s.setCode(next)
    s.onLive()
    if (active.track) {
      s.postParent({
        type: '128:mcp-context',
        track: active.plugin?.name || active.track.name,
        trackId: active.track.id,
        title: s.meta.title,
        bpm: s.meta.bpm,
        lines: `1–${next.split('\n').length}`,
        snippet: next.trim().slice(0, 600),
      })
    }
  }

  function toggleBypass() {
    if (!active.track || !active.unit) return
    updateCode(togglePluginCall(s.code, active.track, active.unit.call))
  }

  const track = active.track
  const trackText = track ? s.code.slice(track.start, track.end) : s.code
  const trackBase = track ? track.start : 0

  return (
    <div className={styles.card} data-theme={s.theme} data-mcp-card="plugin">
      <McpHeader
        meta={s.meta}
        title={active.plugin ? `${active.plugin.name} · ${s.meta.title || demo?.title || 'Patch'}` : s.meta.title}
        subtitle={demo?.hint || active.plugin?.description}
        eng={s.eng}
        dirty={s.dirty}
        edited={s.edited}
        onRun={() => void s.run()}
        onRevert={s.revert}
        onOpen={() => void s.openInStudio()}
        extra={active.unit && isEffect ? (
          <SegmentedControl
            className="small"
            label="Compare"
            value={active.unit.off ? 'dry' : 'wet'}
            onChange={toggleBypass}
            items={[{id: 'dry', label: 'Dry'}, {id: 'wet', label: 'Wet'}]}
          />
        ) : null}
      />

      <div ref={bodyRef} className={styles.pluginBody}>
        {s.error && (
          <div className="banner error">
            <pre>{String(s.error.message ?? s.error)}</pre>
            <span className="grow"/>
            {s.edited && <Button variant="quiet" onPress={s.revert}>Reset</Button>}
          </div>
        )}

        {active.unit && track && (
          <div className={styles.faceStage} data-plugin-face={active.plugin?.id}>
            <PluginFace
              immediateKeys
              unit={active.unit}
              track={track}
              code={s.code}
              setCode={updateCode}
              onToggle={isEffect ? toggleBypass : undefined}
            />
          </div>
        )}

        <div className={styles.patchCodeCard}>
          <Editor
            value={trackText}
            base={trackBase}
            firstLine={lineOf(s.code, trackBase)}
            track={track?.id}
            live={s.live}
            label={(active.plugin?.name || 'Patch') + ' Strudel code'}
            song={{sections: s.meta.sections, bars: s.meta.bars}}
            onRun={() => void s.run()}
            onLive={s.onLive}
            onChange={(next: string) => {
              const full = track
                ? s.code.slice(0, track.start) + next + s.code.slice(track.end)
                : next
              updateCode(full)
            }}
          />
        </div>
      </div>
    </div>
  )
}
