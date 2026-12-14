'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useState} from 'react'
import Devices from './Devices'
import {Sheet, Button, SegmentedControl} from '../ui'
import {isGuest} from '../../lib/guest'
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
  const [page, setPage] = useState('general')
  const s = useSettings()
  const widgets = useShowWidgets()
  const fs = folder.useFolder()
  const [plugins, setPlugins] = useState([])
  const [, bump] = useState(0)
  useEffect(() => { const f = () => setPlugins(rememberedPlugins()); f(); return onPluginsChange(f) }, [])
  const cached = keys('128.arrange.').length, spots = keys('128.pos.').length

  return <Sheet label="Settings" className="settings" onClose={onClose}>
    <h2>Settings</h2>
    <SegmentedControl label="Settings section" className="segmented settingsNav" value={page} onChange={setPage}
      items={[{id: 'general', label: 'General'}, ...(isGuest() ? [] : [{id: 'devices', label: 'Devices'}]), {id: 'advanced', label: 'Advanced'}]}/>
    <div className="settingsContent" key={page}>
      {page === 'general' && <>
        <section>
          <h3>Folder</h3>
          {!fs.supported ? <p className="setNote">Folders need Chrome, Edge or Arc. Songs you make are kept in this browser instead.</p>
            : <div className="setRow">
              <span><b>{fs.name ?? 'No folder open'}</b><small>{fs.status === 'open' ? `${fs.songs.length} songs` : fs.status === 'prompt' ? 'Click reconnect to give access again' : 'Open songs from your computer'}</small></span>
              <span className="setActions">
                {fs.status === 'prompt' && <Button onPress={() => folder.reconnect()}>Reconnect</Button>}
                {fs.status === 'open' ? <Button onPress={() => folder.disconnect()}>Disconnect</Button> : <Button onPress={() => folder.pick()}>Open a folder…</Button>}
              </span>
            </div>}
        </section>

        <section>
          <h3>Workspace</h3>
          <div className="setRow">
            <span><b>Theme</b><small>Auto follows your system</small></span>
            <SegmentedControl className="segmented small" label="Theme" value={s.theme ?? 'auto'} onChange={theme => setSetting('theme', theme)}
              items={[{id: 'auto', label: 'Auto'}, {id: 'light', label: 'Light'}, {id: 'dark', label: 'Dark'}]}/>
          </div>
          <Toggle label="Inline controls" hint="Show sliders and scopes in Code (W)" value={widgets} onChange={setShowWidgets}/>
          <Toggle label="Reduce motion" hint="Limit animation in 128 Computer" value={s.reduceMotion} onChange={v => setSetting('reduceMotion', v)}/>
        </section>
      </>}
      {page === 'devices' && <Devices/>}
      {page === 'advanced' && <>
        <section>
          <h3>Agents</h3>
          <Toggle label="Agent cursor" hint="Show where an agent is working in the arrangement" value={s.agentCursor} onChange={v => setSetting('agentCursor', v)}/>
          <Toggle label="Edit notifications" hint="A note each time an agent changes the song" value={s.agentToasts} onChange={v => setSetting('agentToasts', v)}/>
        </section>

        {plugins.length > 0 && <section>
          <h3>External plugins</h3>
          {plugins.map(p => <div className="setRow" key={p.id}>
            <span><b>{p.name}</b><small>{p.state === 'allowed' ? 'Allowed' : 'Blocked'}</small></span>
            <Button onPress={() => forgetPlugin(p.id)}>Forget</Button>
          </div>)}
        </section>}

        <section>
          <h3>Storage</h3>
          <div className="setRow"><span><b>Your songs in this browser</b><small>{mine.length} {mine.length === 1 ? 'song' : 'songs'}</small></span></div>
          <div className="setRow"><span><b>Cached layouts</b><small>{cached} {cached === 1 ? 'song' : 'songs'} · makes songs open instantly</small></span>
            <Button isDisabled={!cached} onPress={() => { drop('128.arrange.'); bump(n => n + 1) }}>Clear</Button></div>
          <div className="setRow"><span><b>Playhead positions</b><small>{spots} remembered</small></span>
            <Button isDisabled={!spots} onPress={() => { drop('128.pos.'); bump(n => n + 1) }}>Clear</Button></div>
        </section>
      </>}
    </div>
    <footer><Button variant="primary" onPress={onClose}>Done</Button></footer>
  </Sheet>
}
