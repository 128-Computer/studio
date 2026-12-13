// Production builds are a static export (deployable as plain assets).
// In development, files ending in .dev.ts are also routes, which adds a
// small endpoint for saving songs back to disk. Files ending in .prod.ts are
// routes only in the export (public sound packs, copied in at build).
import {readdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {validateSupportUrl} from './lib/support.ts'

const dev = process.env.NODE_ENV !== 'production'
// Validate before Next embeds the public link in any client chunks.
validateSupportUrl(process.env.NEXT_PUBLIC_DONATE_URL, {production: !dev})

export default {
  // With the static export, NEXT_DIST_DIR only moves the finished site; the
  // build still uses .next as scratch, the same folder `pnpm dev` uses.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  output: dev ? undefined : 'export',
  pageExtensions: dev ? ['tsx', 'ts', 'dev.ts'] : ['tsx', 'ts', 'prod.ts'],
  // A checkout can gain plugins or covers while the dev server is stopped.
  webpack(config, {dev, isServer}) {
    // Bundle the public folder instructions verbatim for offline connections.
    config.module.rules.push({test: /[\\/]public[\\/]AGENTS\.md$/, type: 'asset/source'})
    if (!isServer) config.module.rules.push({
      test: /[\\/]@strudel[\\/]core[\\/]dist[\\/]index\.mjs$/,
      enforce: 'pre',
      loader: fileURLToPath(new URL('./scripts/strudel-url.mjs', import.meta.url)),
    })
    // Cold studio loads can hit the edge's crawler request limit before
    // hydration. Keep the initial fan-out small without pulling in lazy tools.
    if (!dev && !isServer) config.optimization.splitChunks.maxInitialRequests = 4
    if (dev && config.cache?.type === 'filesystem') {
      const entries = ['plugins', 'covers'].map(dir => readdirSync(dir).sort())
      config.cache.version += JSON.stringify(entries)
    }
    return config
  },
  ...(dev && {async rewrites() {
    return [
      {source: '/r/:path*', destination: '/open'},
      {source: '/p/:path*', destination: '/share'},
      ...['embed', 'poster'].flatMap(view => [
        {source: '/' + view + '/:kind(gh|gist)/:path*', destination: '/share'},
        {source: '/' + view + '/:key(snapshot|[a-fA-F0-9]{20,40})', destination: '/share'},
      ]),
      {source: '/my/:id', destination: '/'}, {source: '/folder/:id', destination: '/'}, {source: '/local/:folder/:id', destination: '/'}, {source: '/gh/:path*', destination: '/'}, ...['github.com', 'gist.github.com', 'raw.githubusercontent.com', 'gist.githubusercontent.com', 'strudel.cc'].map(h => ({source: '/' + h + '/:path*', destination: '/'})), {source: '/strudel.cc', destination: '/'}, {source: '/gist/:path*', destination: '/'}, {source: '/api/:path*', destination: 'http://127.0.0.1:' + (process.env.FUNCTIONS_PORT || 3129) + '/api/:path*'}]
  }}),
  devIndicators: false,
  poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
}
