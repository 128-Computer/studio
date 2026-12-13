// Legacy URLs on static hosts. Hard links keep one physical copy of the audio.
import {link, mkdir, readdir} from 'node:fs/promises'
import {join} from 'node:path'
import catalog from '../catalog.json' with {type: 'json'}

const out = process.env.NEXT_DIST_DIR || 'out'
for (const id of ['afterhours', 'room-takes']) {
  if (!catalog.packs.includes(id)) continue
  const src = join(out, 'packs', id)
  const dest = join(out, id)
  await mkdir(dest, {recursive: true})
  for (const file of await readdir(src, {withFileTypes: true})) {
    if (file.isFile()) await link(join(src, file.name), join(dest, file.name))
  }
}
