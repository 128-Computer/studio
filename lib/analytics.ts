// SPDX-License-Identifier: AGPL-3.0-or-later
// The pathname only. Never send an unlisted song ID, repository, or local filename.
export function analyticsPath(pathname: string): string | null {
  const [, section, key] = pathname.split('/')
  switch (section) {
    case 'admin': case 'render': case 'github': return null
    case 'my': return '/my'
    case 'local': case 'folder': return '/local'
    case 'gist': case 'gist.github.com': case 'gist.githubusercontent.com': return '/gist'
    case 'gh': case 'github.com': case 'raw.githubusercontent.com': return '/gh'
    case 'strudel.cc': return '/strudel.cc'
    case 'p': case 'r': case 'embed': case 'poster':
      if (key === 'gh') return '/' + section + '/gh'
      if (key === 'gist' || /^[a-f0-9]{20,40}$/i.test(key)) return '/' + section + '/gist'
      break
  }
  return pathname
}
