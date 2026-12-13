'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useState} from 'react'
import {Sheet, Button} from '../ui'
import {useSettings, setSetting} from '../../lib/storage/settings'
import {useShowWidgets, setShowWidgets} from '../../lib/storage/widgetPref'
import {rememberedPlugins, forgetPlugin, onPluginsChange} from '../../lib/extensions/plugins'
import * as folder from '../../lib/storage/folder'

const keys = prefix => { try { return Object.keys(localStorage).filter(k => k.startsWith(prefix)) } catch { return [] } }
const drop = prefix => { for (const k of keys(prefix)) localStorage.removeItem(k) }

function Toggle({label, hint, value, onChange}) {
  return <label className="setRow">
    <span><b>{label}</b>{hint && <small>{hint}</small>}</span>
    <input type="checkbox" role="switch" className="setSwitch" checked={!!value} onChange={e => onChange(e.target.checked)}/>
  </label>
}

export default function Settings({onClose, mine = []}) {
  const s = useSettings()
  const widgets = useShowWidgets()
  const fs = folder.useFolder()
  const [plugins, setPlugins] = useState([])
  const [, bump] = useState(0)
  useEffect(() => { const f = () => setPlugins(rememberedPlugins()); f(); return onPluginsChange(f) }, [])
  const cached = keys('128.arrange.').length, spots = keys('128.pos.').length

  return <Sheet label="Settings" className="settings" onClose={onClose}>
    <h2>Settings</h2>
    <p className="setLead">Everything here stays in this browser.</p>

    <section>
      <h3>Folder</h3>
      {!fs.supported ? <p className="setNote">Folders need Chrome, Edge or Arc. Songs you make are kept in this browser instead.</p>
        : <div className="setRow">
          <span><b>{fs.name ?? 'No folder open'}</b><small>{fs.status === 'open' ? `${fs.songs.length} songs · agents edit these files directly` : fs.status === 'prompt' ? 'Click reconnect to give access again' : 'Open a folder of songs your agent can edit'}</small></span>
          <span className="setActions">
            {fs.status === 'prompt' && <Button onPress={() => folder.reconnect()}>Reconnect</Button>}
            {fs.status === 'open' ? <Button onPress={() => folder.disconnect()}>Disconnect</Button> : <Button onPress={() => folder.pick()}>Open a folder…</Button>}
          </span>
        </div>}
    </section>

    <section>
      <h3>Appearance</h3>
      <div className="setRow">
        <span><b>Theme</b><small>Auto follows your system</small></span>
        <span className="setSeg" role="radiogroup" aria-label="Theme">
          {(['auto', 'light', 'dark'] as const).map(t => <label key={t}>
            <input type="radio" name="theme" value={t} checked={(s.theme ?? 'auto') === t} onChange={() => setSetting('theme', t)}/>
            <span>{t[0].toUpperCase() + t.slice(1)}</span>
          </label>)}
        </span>
      </div>
    </section>

    <section>
      <h3>Editor</h3>
      <Toggle label="Widgets in the code" hint="Sliders, piano rolls and scopes inline with the code (W)" value={widgets} onChange={setShowWidgets}/>
      <Toggle label="Reduce motion" hint="Stop animated faces, pulses and cursor tours" value={s.reduceMotion} onChange={v => setSetting('reduceMotion', v)}/>
    </section>

    <section>
      <h3>Agents</h3>
      <Toggle label="Agent cursor" hint="Show where an agent is working in the arrangement" value={s.agentCursor} onChange={v => setSetting('agentCursor', v)}/>
      <Toggle label="Edit notifications" hint="A note each time an agent changes the song" value={s.agentToasts} onChange={v => setSetting('agentToasts', v)}/>
    </section>

    <section>
      <h3>Plugins from outside</h3>
      {plugins.length ? plugins.map(p => <div className="setRow" key={p.id}>
        <span><b>{p.name}</b><small>{p.state === 'allowed' ? 'Allowed' : 'Blocked'}</small></span>
        <Button onPress={() => forgetPlugin(p.id)}>Forget</Button>
      </div>) : <p className="setNote">None yet. A plugin your agent adds asks before it runs.</p>}
    </section>

    <section>
      <h3>Storage</h3>
      <div className="setRow"><span><b>Your songs in this browser</b><small>{mine.length} {mine.length === 1 ? 'song' : 'songs'}</small></span></div>
      <div className="setRow"><span><b>Cached layouts</b><small>{cached} {cached === 1 ? 'song' : 'songs'} · makes songs open instantly</small></span>
        <Button isDisabled={!cached} onPress={() => { drop('128.arrange.'); bump(n => n + 1) }}>Clear</Button></div>
      <div className="setRow"><span><b>Playhead positions</b><small>{spots} remembered</small></span>
        <Button isDisabled={!spots} onPress={() => { drop('128.pos.'); bump(n => n + 1) }}>Clear</Button></div>
    </section>

    <footer><Button variant="primary" onPress={onClose}>Done</Button></footer>
  </Sheet>
}
