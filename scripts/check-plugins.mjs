#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Checks library plugins without running them. 128-Computer/library runs a copy
// from .github/scripts on every pull request, from the base branch.
//   node scripts/check-plugins.mjs <repo> --all
//   node scripts/check-plugins.mjs <repo> --changed changed.txt [--maintainer]
import {readFileSync, readdirSync, statSync, existsSync, writeFileSync} from 'node:fs'
import {join, extname} from 'node:path'

export const LIMITS = {code: 64_000, art: 1_000_000, manual: 50_000, folder: 5_000_000, files: 60}
const ID = /^[a-z0-9][a-z0-9-]*$/
const FILE = /^(plugin\.json|index\.js|face\.jsx?|[A-Za-z0-9][\w.-]*\.md|art\/[\w.-]+\.(webp|png|json|md))$/
const IDENT = /^[a-zA-Z_]\w*$/
const LICENSE = 'GPL-3.0-or-later'

const FORBIDDEN = [
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection/, 'talks to the network'],
  [/\bimport\s*\(|import\s*\.\s*meta|importScripts|new\s+Worker|SharedWorker|serviceWorker|addModule|createObjectURL|\bBlob\b|data:text|data:application/, 'loads other code'],
  [/\beval\s*\(|\bFunction\s*\(|\bnew\s+Function\b|setTimeout\s*\(\s*['"`]|setInterval\s*\(\s*['"`]/, 'builds code from text'],
  [/localStorage|sessionStorage|indexedDB|caches\s*\.|document\s*\.\s*cookie|cookieStore/, "reads or writes the browser's storage"],
  [/showDirectoryPicker|showOpenFilePicker|showSaveFilePicker|FileSystem\w*Handle|navigator\s*\.\s*storage/, 'touches files on the computer'],
  [/\blocation\s*\.\s*(href|assign|replace)|window\s*\.\s*open|history\s*\.\s*(push|replace)State|innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write/, 'navigates or writes HTML into the page'],
  [/navigator\s*\.\s*(credentials|geolocation|mediaDevices|usb|serial|bluetooth|hid)|getUserMedia|Notification\s*\(/, 'uses devices or permissions'],
  [/\bstudio\s*\.|window\s*\.\s*studio/, 'drives the studio itself'],
  [/\batob\s*\(|\bbtoa\s*\(|fromCharCode|fromCodePoint|unescape\s*\(/, 'hides text in an encoding'],
  [/__proto__|Reflect\s*\.|Object\s*\.\s*(defineProperty|setPrototypeOf)|\.\s*constructor\s*\(/, 'reaches into JavaScript internals'],
  [/\b(?:window|globalThis|self|top|parent|frames)\s*\[|\b(?:self|parent|frames)\s*\.\s*(?:fetch|eval|Function|open|location|document|localStorage|sessionStorage|indexedDB|postMessage|caches|cookieStore|navigator)\b/, 'reaches a browser global dynamically'],
]
const REVIEW = [
  [/navigator\s*\.\s*clipboard/, 'uses the clipboard'],
  [/\bdocument\s*\./, 'touches the page document'],
  [/\bwindow\s*\.\s*\w|\bglobalThis\b/, 'reaches a global'],
  [/(?<!port\s*\.\s*)\bpostMessage\b/, 'sends a message outside an audio worklet port'],
  [/['"`][^'"`\n]{400,}['"`]/, 'has a very long string'],
]
const SECRETS = /(ghp_|gho_|ghu_|ghs_|github_pat_)[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9-_]{20,}|AKIA[0-9A-Z]{16}|xox[abpr]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|sfa_[A-Za-z0-9]{16,}/
const HIDDEN = /[​-‏‪-‮⁠-⁤⁦-⁩﻿]/
const MAGIC = {
  webp: b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP',
  png: b => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
}

const record = v => !!v && typeof v === 'object' && !Array.isArray(v)
const text = v => typeof v === 'string' && !!v.trim()

export function checkManifest(id, m) {
  const errors = []
  const bad = field => errors.push(`plugin.json has an invalid ${field}.`)
  if (!record(m)) return ['plugin.json is not a JSON object.']
  if (m.id !== id) bad('id (it must match the folder name)')
  if (!text(m.name)) bad('name')
  if (typeof m.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(m.version)) bad('version (x.y.z)')
  if (m.license !== LICENSE) errors.push(`plugin.json must set "license": "${LICENSE}", the library's plugin licence.`)
  if (!text(m.author)) bad('author (who made it)')
  if (!text(m.description)) bad('description')
  if ('tags' in m && (!Array.isArray(m.tags) || !m.tags.every(text))) bad('tags')
  if (!Array.isArray(m.examples) || !m.examples.length) errors.push('plugin.json needs at least one entry in examples, so people can hear it.')
  else m.examples.forEach((e, i) => { if (!record(e) || !text(e.title) || !text(e.code)) bad(`examples[${i}]`) })
  if (!record(m.provides)) bad('provides')
  else for (const [kind, names] of Object.entries(m.provides)) {
    if (!['functions', 'effects', 'worklets', 'sounds'].includes(kind) || !Array.isArray(names) || new Set(names).size !== names.length
      || !names.every(n => kind === 'functions' ? IDENT.test(n) && !['__proto__', 'prototype', 'constructor'].includes(n) : /^[\w-]+$/.test(n))) bad('provides.' + kind)
  }
  if (m.params !== undefined) {
    if (!record(m.params)) bad('params')
    else for (const [fn, specs] of Object.entries(m.params)) {
      if (!IDENT.test(fn) || !Array.isArray(specs)) { bad('params.' + fn); continue }
      for (const p of specs) {
        if (!record(p) || !IDENT.test(p.name ?? '')) { bad('parameter in ' + fn); continue }
        const {min = -Infinity, max = Infinity, step = 1} = p
        if (typeof min !== 'number' || typeof max !== 'number' || typeof step !== 'number' || min >= max || step <= 0
          || (typeof p.default === 'number' && (p.default < min || p.default > max))) bad(`range for ${fn}.${p.name}`)
      }
    }
  }
  return errors
}

function stripComments(code) {
  let out = '', i = 0, quote = ''
  while (i < code.length) {
    const c = code[i], next = code[i + 1]
    if (quote) {
      out += c
      if (c === '\\' && i + 1 < code.length) { out += next; i += 2; continue }
      if (c === quote) quote = ''
      i++
      continue
    }
    if (c === "'" || c === '"' || c === '`') { quote = c; out += c; i++; continue }
    if (c === '/' && next === '/') {
      while (i < code.length && code[i] !== '\n') { out += ' '; i++ }
      continue
    }
    if (c === '/' && next === '*') {
      out += '  '; i += 2
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) {
        out += code[i] === '\n' ? '\n' : ' '
        i++
      }
      if (i < code.length) { out += '  '; i += 2 }
      continue
    }
    out += c
    i++
  }
  return out
}

const lineAt = (s, index) => {
  let line = 1
  for (let i = 0; i < index; i++) if (s.charCodeAt(i) === 10) line++
  return line
}

export function scanCode(name, code) {
  const errors = [], review = []
  if (SECRETS.test(code)) errors.push(`${name} contains what looks like a secret key.`)
  if (HIDDEN.test(code)) errors.push(`${name} contains invisible characters.`)
  for (const m of code.matchAll(/^\s*import\s[^'"]*from\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm)) {
    const from = m[1] ?? m[2]
    if (/^face\.jsx?$/.test(name) && from === '../../lib/scene') continue
    if (from !== 'react' && !/^\.\/[\w-]+\.(js|jsx)$/.test(from)) errors.push(`${name} imports "${from}". Plugins may import react and their own files. Faces may also import ../../lib/scene.`)
  }
  const clean = /\.(js|jsx)$/.test(name) ? stripComments(code) : code
  for (const [re, why] of FORBIDDEN) {
    const m = re.exec(clean)
    if (m) errors.push(`${name}:${lineAt(clean, m.index)} ${why}, which plugins never need.`)
  }
  for (const [re, why] of REVIEW) {
    const m = re.exec(clean)
    if (m) review.push(`${name}:${lineAt(clean, m.index)} ${why}.`)
  }
  return {errors, review}
}

export function checkPlugin(root, id) {
  const dir = join(root, 'plugins', id)
  const errors = [], review = []
  if (!ID.test(id)) return {errors: [`"${id}" is not a valid plugin id: lowercase letters, digits and hyphens.`], review}
  const files = walk(dir)
  if (files.length > LIMITS.files) errors.push(`The plugin has ${files.length} files; the limit is ${LIMITS.files}.`)
  let total = 0
  for (const f of files) {
    const size = statSync(join(dir, f)).size
    total += size
    if (!FILE.test(f)) { errors.push(`${f} is not a file a plugin may contain (plugin.json, index.js, face.js or face.jsx, Markdown, art/*.webp|png|json|md).`); continue }
    const ext = extname(f).slice(1)
    if (MAGIC[ext] && !MAGIC[ext](readFileSync(join(dir, f)))) errors.push(`${f} is not really a .${ext} file.`)
    const limit = /\.(js|jsx)$/.test(f) ? LIMITS.code : /\.md$/.test(f) ? LIMITS.manual : LIMITS.art
    if (size > limit) errors.push(`${f} is ${size} bytes; the limit is ${limit}.`)
  }
  if (total > LIMITS.folder) errors.push(`The plugin is ${total} bytes; the limit is ${LIMITS.folder}.`)
  if (!files.includes('index.js')) errors.push('The plugin needs an index.js.')
  if (!files.includes('plugin.json')) errors.push('The plugin needs a plugin.json.')
  else {
    let m
    try { m = JSON.parse(readFileSync(join(dir, 'plugin.json'), 'utf8')) } catch { errors.push('plugin.json is not valid JSON.') }
    if (m !== undefined) errors.push(...checkManifest(id, m))
  }
  for (const f of files.filter(f => /\.(js|jsx|json|md)$/.test(f))) {
    const r = scanCode(f, readFileSync(join(dir, f), 'utf8'))
    errors.push(...r.errors)
    if (/\.(js|jsx)$/.test(f)) review.push(...r.review)
  }
  return {errors, review}
}

function walk(dir, base = '') {
  if (!existsSync(dir)) return []
  return readdirSync(dir, {withFileTypes: true}).flatMap(e => {
    const rel = base ? base + '/' + e.name : e.name
    if (e.isSymbolicLink()) return [rel + ' (link)']
    return e.isDirectory() ? walk(join(dir, e.name), rel) : [rel]
  })
}

export function checkChanged(root, changed, {maintainer = false} = {}) {
  const errors = [], review = [], ids = new Set()
  for (const path of changed) {
    const m = path.match(/^plugins\/([^/]+)\//)
    if (m) ids.add(m[1])
    else if (!maintainer) errors.push(`${path}: pull requests from outside the team may only change plugins/<id>/. Songs go to 128-Computer/community, and packs need a maintainer.`)
  }
  for (const id of ids) {
    if (!existsSync(join(root, 'plugins', id))) continue
    const r = checkPlugin(root, id)
    errors.push(...r.errors.map(e => `plugins/${id}: ${e}`))
    review.push(...r.review.map(e => `plugins/${id}/${e}`))
  }
  return {errors, review, plugins: [...ids]}
}

if (import.meta.filename === process.argv[1]) {
  const [root = '.', mode, list] = process.argv.slice(2)
  const maintainer = process.argv.includes('--maintainer')
  const changed = mode === '--all'
    ? readdirSync(join(root, 'plugins')).filter(id => !id.startsWith('_')).map(id => `plugins/${id}/`)
    : readFileSync(list, 'utf8').split('\n').filter(Boolean)
  const r = checkChanged(root, changed, {maintainer})
  const lines = ['## Plugin check', '']
  if (!r.errors.length) lines.push(r.plugins.length ? `Passed: ${r.plugins.join(', ')}.` : 'No plugins changed.')
  else lines.push('Failed:', '', ...r.errors.map(e => '- ' + e))
  if (r.review.length) lines.push('', 'For the reviewer to read closely:', '', ...r.review.map(e => '- ' + e))
  const out = lines.join('\n') + '\n'
  process.stdout.write(out)
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, out, {flag: 'a'})
  process.exit(r.errors.length ? 1 : 0)
}
