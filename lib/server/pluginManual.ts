// SPDX-License-Identifier: AGPL-3.0-or-later
import {readFile} from 'node:fs/promises'
import type {PluginManifest} from '../contracts'
import {manualFile} from '../extensions/manifest.ts'
import {regularFile, validId} from './packFiles.ts'

export async function readPluginManual({id, docs}: PluginManifest, root = 'plugins') {
  const file = manualFile(docs)
  if (!file) return
  if (!validId(id)) throw new Error('Invalid plugin id')
  const manual = await readFile(await regularFile(root, [id, file]), 'utf8')
  if (!manual.trim()) throw new Error('Empty manual for ' + id)
  return {file, manual}
}
