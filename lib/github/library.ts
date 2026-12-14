// SPDX-License-Identifier: AGPL-3.0-or-later
// Submit a folder plugin to 128-Computer/library as a pull request from the
// person's fork. The library's own check reads it, and a maintainer merges it.
import {forkAndOpen} from './community.ts'
import type {RepoFile} from './client.ts'

export const LIBRARY = {owner: '128-Computer', repo: 'library'}
export const LIBRARY_GUIDE = `https://github.com/${LIBRARY.owner}/${LIBRARY.repo}/blob/main/CONTRIBUTING.md`
export const PLUGIN_FILE = /^(plugin\.json|index\.js|face\.jsx?|[A-Za-z0-9][\w.-]*\.md|art\/[\w.-]+\.(webp|png|json|md))$/

const line = (s: unknown) => String(s ?? '').replace(/[\r\n<>]/g, ' ').trim().slice(0, 300)

export function pluginPrBody({id, name, author, description, example}: {id: string, name: string, author: string, description: string, example?: string}) {
  return `<!-- Sent from 128.computer. Nothing ships until a maintainer merges it. -->

**What it does:** ${line(description)}

**Made by:** ${line(author)}

**Try it:**

\`\`\`js
${String(example ?? `// @uses ${id}`).slice(0, 2000).replaceAll('\`\`\`', "'''")}
\`\`\`

- [x] \`plugins/${id}/plugin.json\` has a name, author, description, licence and an example
- [ ] I made this, or I have the right to share it under GPL-3.0-or-later

---

<details>
<summary>Reviewer checklist</summary>

- [ ] **Check plugins** passed. Read every line it lists for review.
- [ ] Read all of \`index.js\` and any \`face.js\` or \`face.jsx\`. It only shapes sound and draws its face, however it is spelled.
- [ ] Loaded it from a connected folder and played the example.
- [ ] The name, description and art are fine to show on /plugins/${id}.

</details>
`
}

export function submitPlugin({login, manifest, files}: {login: string, manifest: {id: string, name: string, author?: string, description?: string, examples?: {code: string}[]}, files: RepoFile[]}) {
  const {id} = manifest
  return forkAndOpen({target: LIBRARY, login, branch: `plugin/${id}`, files: files.map(f => ({...f, path: `plugins/${id}/${f.path}`})),
    title: `the ${manifest.name} plugin`, studioPath: `plugins/${id}/plugin.json`,
    body: () => pluginPrBody({id, name: manifest.name, author: manifest.author || login, description: manifest.description || '', example: manifest.examples?.[0]?.code})})
}
