// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {parseMeta, splitTracks} from '../lib/song/parse.ts'
import {nudgeNumber, tokenize} from '../lib/song/tokenize.ts'
import {addPluginToTrack} from '../lib/extensions/pluginEdits.ts'
import {writeParam} from '../lib/extensions/pluginParams.ts'
import {duplicateTrack} from '../lib/song/edits.ts'
import {stepsOf, swapTrackSound} from '../lib/song/soundEdits.ts'
import {soundFromFile} from '../lib/storage/userSamples.ts'
import {dedupeSounds, withGitHubSamples} from '../lib/github/links.ts'
import {communityFiles, samplesBase} from '../lib/github/community.ts'
import {readCookie, setCookie} from '../functions/api/github/_auth.ts'
import {handle as handleAccount} from '../functions/api/account/_account.ts'
import {handle as handleFreesound} from '../functions/api/freesound/_freesound.ts'
import {d1} from '../scripts/d1-sqlite.ts'
import {ensureSchema} from '../functions/api/account/_db.ts'
import {topTrackLabels} from '../functions/_music.ts'

test('splitTracks preserves multi-line tracks across interior blank lines, comments, objects and long titles', async () => {
  const longTitle = 'Lead synth — wide stereo detuned sawtooth melody in D minor'
  const code = [
    '// @title Audit Song',
    '// @bpm 132',
    'setcpm(132/4)',
    '',
    'const helper = x => {',
    '  const cfg = {',
    '    fakeLabel: 1,',
    '  }',
    '  return x',
    '}',
    '',
    `// ${longTitle}`,
    'lead: score(`',
    '  d5 ~ f5 a5',
    '',
    '  c5 ~ d5 ~',
    '`, {',
    '  s: "sawtooth",',
    '',
    '  cutoff: 1800,',
    '})',
    '',
    '  .tape({drive: .3})',
    '  .gain(.8)',
    '',
    '/* hidden:',
    'notATrack: s("bd")',
    '*/',
    'const between = 0.5',
    '',
    '// Sub',
    'sub: note("d1").s("sine").gain(between)',
  ].join('\n')

  const tracks = splitTracks(code)
  assert.deepEqual(tracks.map(t => t.id), ['lead', 'sub'])
  assert.deepEqual(topTrackLabels(code), ['lead', 'sub'])
  assert.equal(tracks[0].name, longTitle)
  assert.match(code.slice(tracks[0].start, tracks[0].end), /\.tape\(\{drive: \.3\}\)/)
  assert.match(code.slice(tracks[0].end, tracks[1].start), /const between = 0\.5/)

  const meta = parseMeta(code)
  assert.equal(meta.title, 'Audit Song')
  assert.equal(meta.facts.tracks.length, 2)

  for (const slug of ['silver-halide', 'tension-wire', 'birdstrike']) {
    const song = await readFile(`songs/${slug}.js`, 'utf8')
    assert.ok(splitTracks(song).length >= 4, `${slug} tracks`)
  }
})

test('tokenize and nudgeNumber handle signed numbers without breaking binary subtraction', () => {
  const html = tokenize('master({ceiling: -7, trim: -.2})\nconst y = a - 7')
  assert.match(html, /class="t-number scrub" data-o="17">-7<\/span>/)
  assert.match(html, /class="t-number scrub" data-o="27">-\.2<\/span>/)
  assert.match(html, /class="t-op">-<\/span> <span class="t-number scrub"/)

  assert.equal(nudgeNumber('-7', 1), '-6')
  assert.equal(nudgeNumber('-7', -2), '-9')
  assert.equal(nudgeNumber('-.2', 4), '.2')
  assert.equal(nudgeNumber('.2', -5), '.0')
})

test('plugin and track code rewriters survive trailing semicolons, apostrophes in comments, and single quotes', () => {
  const withComment = "kick: s('bd*4').gain(.8); // don't clip the transient\n"
  const kickTrack = splitTracks(withComment)[0]
  const added = addPluginToTrack(withComment, kickTrack, {id: 'tape', name: 'Tape', version: '1.0.0', license: 'GPL-3.0-or-later', provides: {functions: ['tape']}}, 'tape')
  assert.ok(added)
  assert.match(added, /kick: s\('bd\*4'\)\.gain\(\.8\)\.tape\(\); \/\/ don't clip the transient/)

  const withObjComments = 'lead: s("sawtooth").tape({\n  drive: .3, // warm\n  /* flutter */ wow: .2\n})\n'
  const specs = [
    {name: 'drive', default: 0.2, step: 0.01},
    {name: 'wow', default: 0.1, step: 0.01},
    {name: 'saturation', default: 0.5, step: 0.01},
  ]
  const updated = writeParam(withObjComments, 'saturation', specs, 'tape', 0.5)
  assert.match(updated, /wow: \.2, saturation: \.5\s*\}/)
  assert.doesNotMatch(updated, /\/\/ warm[^\n]*saturation/)

  const dupSource = [
    '// Lead // let note ring',
    'const lead_ = {a: 1, room: .4}',
    'lead: note("c4").s("sawtooth").withValue(v => ({...lead_, a: lead_.a, room: .5}))',
  ].join('\n')
  const leadTrack = splitTracks(dupSource)[0]
  const duped = duplicateTrack(dupSource, leadTrack)
  assert.match(duped.code, /const lead2_ = \{a: 1, room: \.4\}/)
  assert.match(duped.code, /lead2: note\("c4"\)\.s\("sawtooth"\)\.withValue\(v => \(\{\.\.\.lead2_, a: lead2_\.a, room: \.5\}\)\)/)

  const singleQuoted = "// s(\"bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~\")\ndrums: s('bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~ bd ~ ~ ~').bank('RolandTR909')\n"
  const drumTrack = splitTracks(singleQuoted)[0]
  const steps = stepsOf(singleQuoted.slice(drumTrack.start, drumTrack.end))
  assert.ok(steps)
  assert.equal(steps.name, 'bd')
  assert.deepEqual(steps.steps, [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false])

  const swapped = swapTrackSound(singleQuoted, drumTrack, {name: 'cp', bank: 'RolandTR808'})
  assert.ok(swapped)
  assert.match(swapped, /s\('cp ~ ~ ~ cp ~ ~ ~ cp ~ ~ ~ cp ~ ~ ~'\)\.bank\('RolandTR808'\)/)
  assert.match(swapped, /\/\/ s\("bd ~ ~ ~/)
})

test('soundFromFile preserves musical note suffixes and 3-4 digit model numbers while grouping variant indices', () => {
  assert.equal(soundFromFile('ukg_vln_d5.wav'), 'ukg_vln_d5')
  assert.equal(soundFromFile('Piano_C4.flac'), 'piano_c4')
  assert.equal(soundFromFile('bass_f#2.wav'), 'bass_f_2')
  assert.equal(soundFromFile('kick_808.wav'), 'kick_808')
  assert.equal(soundFromFile('loop_128.wav'), 'loop_128')
  assert.equal(soundFromFile('kick01.wav'), 'kick')
  assert.equal(soundFromFile('kick_02.wav'), 'kick')
  assert.equal(soundFromFile('Snare 2.wav'), 'snare')
})

test('GitHub save and Community submission deduplicate sounds and inject await samples(...) cleanly', () => {
  const blob = new Blob(['RIFF'])
  const s1 = {key: 'folder_ukg_vln_d5', name: 'ukg_vln_d5', bank: 'folder', plain: true, source: 'Samples', files: [{name: 'ukg_vln_d5.wav', ext: 'wav', blob}]}
  const s2 = {key: 'mine_ukg_vln_d5', name: 'ukg_vln_d5', bank: 'mine', plain: true, source: 'Yours', files: [{name: 'ukg_vln_d5.wav', ext: 'wav', blob}]}
  assert.equal(dedupeSounds([s1, s2]).length, 1)

  const raw = '// @title Test\nsetcpm(132/4)\n\nlead: s("ukg_vln_d5")\n'
  const base = 'https://raw.githubusercontent.com/alice/songs/main/songs/samples/'
  const injected = withGitHubSamples(raw, [s1, s2], base)
  assert.match(injected, /await samples\(\{"folder_ukg_vln_d5":"ukg_vln_d5\/0001\.wav","ukg_vln_d5":"ukg_vln_d5\/0001\.wav"\}, "https:\/\/raw\.githubusercontent\.com\/alice\/songs\/main\/songs\/samples\/"\) \/\/ 128-github-samples/)
  const reinjected = withGitHubSamples(injected, [s1], 'https://raw.githubusercontent.com/alice/songs/dev/songs/samples/')
  assert.equal((reinjected.match(/128-github-samples/g) ?? []).length, 1)
  assert.match(reinjected, /\/dev\/songs\/samples\//)

  const files = communityFiles('through-the-gate', raw, {sounds: [s1, s2]})
  assert.equal(files.filter(f => f.path.includes('/samples/')).length, 1)
  const songFile = files.find(f => f.path.endsWith('/song.js'))!
  assert.ok(String(songFile.content).includes(samplesBase('through-the-gate')))
})

test('GitHub refresh cookies use __Host- on HTTPS, fall back on HTTP dev, and reject duplicate cookie names', () => {
  const httpsCookie = setCookie('sealed', 3600, true)
  assert.match(httpsCookie, /^__Host-gh_refresh=sealed; Path=\/; Max-Age=3600; HttpOnly; Secure; SameSite=Strict$/)
  const httpCookie = setCookie('sealed', 3600, false)
  assert.match(httpCookie, /^gh_refresh=sealed; Path=\/api\/github; Max-Age=3600; HttpOnly; SameSite=Strict$/)

  assert.equal(readCookie('__Host-gh_refresh=abc'), 'abc')
  assert.equal(readCookie('__Host-gh_refresh=abc; __Host-gh_refresh=def'), null)
  assert.equal(readCookie('gh_refresh=abc; gh_refresh=def', 'gh_refresh'), null)
})

test('Account function returns 503 on GitHub rate limit instead of 401 sign-out, and Freesound sets Vary', async () => {
  const DB = d1()
  await ensureSchema(DB)
  const rateLimitedFetch = (async () => new Response(JSON.stringify({message: 'API rate limit exceeded'}), {
    status: 403,
    headers: {'content-type': 'application/json', 'x-ratelimit-remaining': '0'},
  })) as typeof fetch
  const res = await handleAccount(
    new Request('https://128.computer/api/account/hello', {
      method: 'POST',
      headers: {origin: 'https://128.computer', authorization: 'Bearer ghu_' + 'x'.repeat(30), 'content-type': 'application/json'},
      body: '{}',
    }),
    {DB, GITHUB_ALLOWED_ORIGINS: 'https://128.computer'},
    rateLimitedFetch,
  )
  assert.equal(res.status, 503)

  const fsFetch = (async () => new Response(JSON.stringify({count: 0, next: null, results: []}), {
    status: 200,
    headers: {'content-type': 'application/json'},
  })) as typeof fetch
  const fsRes = await handleFreesound(
    new Request('https://128.computer/api/freesound/search?query=kick', {headers: {origin: 'https://128.computer'}}),
    {FREESOUND_API_KEY: 'test-key', FREESOUND_ALLOWED_ORIGINS: 'https://128.computer'},
    fsFetch,
  )
  assert.equal(fsRes.status, 200)
  assert.equal(fsRes.headers.get('vary'), 'Origin, Referer')
})
