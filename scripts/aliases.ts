import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const out = process.env.NEXT_DIST_DIR || 'out'
// Next exports the /sounds page's flight payload to sounds.txt, colliding
// with the public text route. Use that route's exact prerendered response.
// /sounds is reached via ordinary anchors, never by a client route transition.
const sounds = await readFile('.next/server/app/sounds.txt.body', 'utf8')
if (!sounds.startsWith('# 128.computer sounds')) throw Error('Invalid sounds guide')
await writeFile(join(out, 'sounds.txt'), sounds)
