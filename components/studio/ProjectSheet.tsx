'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useMemo, useState} from 'react'
import {toast} from 'sonner'
import {Button, Sheet} from '../ui'
import {downloadBlob} from '../../lib/exportSong'
import {withFrom} from '../../lib/song/attribution'
import {validateSong} from '../../lib/song/validateSong'
import {readProject, writeProject, soundSize, suggestedSounds, type PrivateSound, type Project} from '../../lib/storage/project'
import * as samples from '../../lib/storage/userSamples'
import * as folder from '../../lib/storage/folder'
import * as engine from '../../lib/audio/engine'
import css from './ProjectSheet.module.css'

const size = (n: number) => n < 1048576 ? Math.ceil(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
type Review = Project & {title: string, warnings: string[]}
type Props = {
  file: File | 'export', code: string, slug: string, inLibrary: boolean, onClose(): void, onImport(code: string): void
}

async function review(file: File | 'export', code: string): Promise<Review> {
  let project: Project
  if (file === 'export') {
    // Wait for the registry to resolve which short names are playable.
    await engine.init()
    await engine.internals().sounds
    if (!samples.getState().loaded) await samples.refresh()
    project = {code, sounds: [...samples.projectSounds(), ...folder.projectSounds()]}
  } else project = await readProject(file)
  // Parsing checks the song without ever evaluating project code.
  const result = await validateSong(project.code)
  if (!result.ok) throw new Error(result.errors.join(' '))
  return {...project, warnings: result.warnings, title: result.summary.title}
}

export default function ProjectSheet({file, code, slug, inLibrary, onClose, onImport}: Props) {
  const importing = file !== 'export'
  const [source] = useState(code)
  const [data, setData] = useState<Review | null>(null)
  const [selected, setSelected] = useState(new Set<PrivateSound>())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let current = true
    review(file, source).then(value => { if (current) setData(value) })
      .catch(e => { if (current) setError(e.message) })
    return () => { current = false }
  }, [file, source])
  const suggested = useMemo(() => new Set(data && !importing ? suggestedSounds(data.code, data.sounds) : []), [data, importing])
  const included = importing ? data?.sounds ?? [] : [...selected]
  const count = included.reduce((n, s) => n + s.files.length, 0)
  const bytes = included.reduce((n, s) => n + soundSize(s), 0)

  async function submit() {
    if (busy || !data) return
    setBusy(true)
    setError('')
    try {
      if (importing) {
        if (included.length) {
          await engine.init()
          await engine.internals().sounds
          await samples.importProjectSounds(included)
        }
        onImport(data.code)
        toast.success('Imported ' + data.title)
      } else {
        const from = location.origin + (inLibrary ? '/s/' + slug : '')
        const zip = await writeProject({code: withFrom(data.code, from), sounds: included})
        downloadBlob(zip, folder.slugOf(slug) + '.zip')
      }
      onClose()
    } catch (e) {
      setError(e.message)
      setBusy(false)
    }
  }
  const heading = importing ? 'Import project' : 'Export project'
  return <Sheet label={heading} className={css.sheet} onClose={() => { if (!busy) onClose() }} dismissable={!busy}>
    <h2>{heading}</h2>
    {data ? <>
      <p><b>{data.title}</b> · song.js</p>
      {importing ? <>
        <p>Opens a new browser copy and adds recordings to Your sounds. The code runs when you import it. Only continue if you trust the source.</p>
        {data.warnings.map(w => <p className={css.warning} key={w}>{w}</p>)}
        <details><summary>Review code</summary><pre className="sharedCode" tabIndex={0}>{data.code}</pre></details>
      </> : <>
        <p>Choose private sounds to include. Each selection includes every take. Anyone with the ZIP can extract the recordings.</p>
        <p>Built-in packs load separately. Install custom packs and plugins on the other device.</p>
      </>}
      {!!data.sounds.length && <>
        <div className={css.heading}><b>Private sounds</b>
          {!!suggested.size && <Button small onPress={() => setSelected(new Set(suggested))} isDisabled={busy}>Select suggested ({suggested.size})</Button>}
        </div>
        <div className={css.list}>
          {data.sounds.map((s, i) => <label key={i}>
            {!importing && <input type="checkbox" checked={selected.has(s)} disabled={busy}
              onChange={() => setSelected(prev => {
                const next = new Set(prev)
                if (next.has(s)) next.delete(s)
                else next.add(s)
                return next
              })}/>}
            <span><b>{s.name}</b> · {s.bank}{suggested.has(s) && <small>Suggested</small>}</span>
            <span>{s.files.length} {s.files.length === 1 ? 'file' : 'files'} · {size(soundSize(s))}</span>
          </label>)}
        </div>
        {!importing && <p>Suggestions use literal sound names. Check for sounds your code selects dynamically.</p>}
      </>}
      <p className={css.summary}>{count ? 'Code + ' + count + (count === 1 ? ' recording' : ' recordings') + ' · ' + size(bytes) + ' of audio' : 'Code only · No private audio'}</p>
    </> : !error && <p role="status">Checking project…</p>}
    {error && <p role="alert" className={css.warning}>{error}</p>}
    <footer>
      <Button isDisabled={busy} onPress={onClose}>Cancel</Button>
      <Button variant="primary" isDisabled={!data || busy} onPress={submit}>
        {busy ? (importing ? 'Importing…' : 'Preparing ZIP…') : importing ? 'Import project' : 'Download ZIP'}
      </Button>
    </footer>
  </Sheet>
}
