// SPDX-License-Identifier: AGPL-3.0-or-later
// A plugin's static preview (public/plugin-faces/<id>.webp) with its size and
// the right-sized copies from `pnpm images`, so pages can reserve its box.
import 'server-only'
import {existsSync} from 'node:fs'
import sharp from 'sharp'

export type PluginPreview = {src: string, width: number, height: number, srcSet?: string}

export async function pluginPreview(id: string): Promise<PluginPreview | null> {
  const file = 'public/plugin-faces/' + id + '.webp'
  if (!existsSync(file)) return null
  const {width = 0, height = 0} = await sharp(file).metadata()
  const sizes = [640, 1280].filter(w => existsSync(`public/plugin-faces/${id}.${w}w.webp`))
  return {src: '/plugin-faces/' + id + '.webp', width, height,
    ...(sizes.length && {srcSet: sizes.map(w => `/plugin-faces/${id}.${w}w.webp ${w}w`).join(', ')})}
}
