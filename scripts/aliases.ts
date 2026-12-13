import {createHash} from 'node:crypto'
import {readFile, readdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const out = process.env.NEXT_DIST_DIR || 'out'
// Next exports the /sounds page's flight payload to sounds.txt, colliding
// with the public text route. Use that route's exact prerendered response.
// /sounds is reached via ordinary anchors, never by a client route transition.
const sounds = await readFile('.next/server/app/sounds.txt.body', 'utf8')
if (!sounds.startsWith('# 128.computer sounds')) throw Error('Invalid sounds guide')
await writeFile(join(out, 'sounds.txt'), sounds)

// Initial Webpack scripts are independent registrations in the same queue.
// Send the shared layout and each route's dependencies in two cacheable
// requests. Keep the runtime, page entry, polyfills and lazy chunks intact.
const scripts = /<script src="(\/_next\/static\/chunks\/[\w%./-]+\.js)" async=""><\/script>/g
const bundles = new Map<string, string>()
async function bundle(paths: string[]) {
  const key = paths.join(',')
  if (bundles.has(key)) return bundles.get(key)!
  const parts = await Promise.all(paths.map(async path => {
    const code = await readFile(join(out, decodeURIComponent(path)), 'utf8')
    if (!code.includes('self.webpackChunk_N_E')) throw Error('Unexpected client script: ' + path)
    // Preserve per-file strict mode.
    return '(function(){\n' + code + '\n}).call(self);\n'
  }))
  const body = parts.join('')
  const hash = createHash('sha256').update(body).digest('hex').slice(0, 20)
  const src = '/_next/static/chunks/start-' + hash + '.js'
  await writeFile(join(out, src), body)
  bundles.set(key, src)
  return src
}

for (const path of await readdir(out, {recursive: true})) {
  if (!path.endsWith('.html')) continue
  const html = await readFile(join(out, path), 'utf8')
  const tags = [...html.matchAll(scripts)]
  const layout = tags.findIndex(m => m[1].includes('/app/layout-'))
  if (layout < 0) continue
  // Register the route dependencies before Next starts hydration. Otherwise
  // the runtime can ask for the same modules under their original URLs.
  const common = tags.slice(0, layout + 1)
  const route = tags.slice(layout + 1).filter(m => !m[1].includes('/app/'))
  const groups = route.length ? [route, common] : [common]
  const urls = await Promise.all(groups.map(group => bundle(group.map(m => m[1]))))
  const startup = urls.map(src => `<script src="${src}" defer=""></script>`).join('')
  let result = html.replace(common[0][0], startup)
  for (const [tag] of [...common.slice(1), ...route]) result = result.replace(tag, '')
  await writeFile(join(out, path), result)
}
