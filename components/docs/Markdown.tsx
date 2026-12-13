// Shared by the agent guide and liner notes. React escapes the source text.
// ### headings with optional {#id}, paragraphs, - lists, ``` code fences,
// | tables, and inline `code`, **bold** and [links](url). Bare URLs on our
// own site become links too. Not a general Markdown parser.
import {Fragment} from 'react'

const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s)`]+[^\s).,`])/g

const external = href => /^https?:\/\/(?!128\.computer)/.test(href) && !href.includes('127.0.0.1') ? {target: '_blank', rel: 'noopener'} : {}

type SongLinks = {bars: number, jump(bar: number): void}
export default function Markdown({text, song}: {text: string, song?: SongLinks}) {
  function inline(text: string, key = ''): React.ReactNode {
    return text.split(INLINE).map((part, i) => {
      const k = key + i
      if (!part) return null
      if (part.startsWith('`') && part.endsWith('`') && part.length > 1) return <code key={k}>{part.slice(1, -1)}</code>
      if (part.startsWith('**') && part.endsWith('**')) return <b key={k}>{inline(part.slice(2, -2), k + 'b')}</b>
      const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (link) {
        const [, label, href] = link
        const bar = Number(href.match(/^#bar-([1-9]\d*)$/)?.[1])
        if (song && bar) return bar <= song.bars
          ? <button key={k} className="barLink" type="button" title={'Jump to bar ' + bar} onClick={() => song.jump(bar)}>{label}</button>
          : <Fragment key={k}>{label}</Fragment>
        if (!/^(https?:\/\/|\/(?![\/\\])|#[\w-])/i.test(href)) return <Fragment key={k}>{label}</Fragment>
        return <a key={k} href={href} {...external(href)}>{label}</a>
      }
      if (/^https?:\/\//.test(part)) return <a key={k} href={part} {...external(part)}>{part.replace(/^https?:\/\//, '')}</a>
      return <Fragment key={k}>{part}</Fragment>
    })
  }
  const lines = text.split('\n'), out = []
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    if (line.startsWith('```')) {
      const body = []
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i])
      i++
      out.push(<pre key={i} className="guideCode"><code>{body.join('\n')}</code></pre>)
      continue
    }
    const h = line.match(/^(#{1,4}) (.+?)(?:\s*\{#([\w-]+)\})?$/)
    if (h) {
      const Tag = ('h' + Math.max(2, h[1].length)) as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6'
      out.push(<Tag key={i} id={song ? undefined : h[3]}>{inline(h[2])}</Tag>)
      i++
      continue
    }
    if (line.startsWith('- ')) {
      const items = []
      while (i < lines.length && lines[i].startsWith('- ')) {
        let item = lines[i].slice(2)
        for (i++; i < lines.length && /^ {2}\S/.test(lines[i]); i++) item += ' ' + lines[i].trim()
        items.push(item)
      }
      out.push(<ul key={i}>{items.map((t, j) => <li key={j}>{inline(t, j + '-')}</li>)}</ul>)
      continue
    }
    if (line.startsWith('|')) {
      const rows = []
      for (; i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i].slice(1, -1).split('|').map(c => c.trim()))
      const [head, , ...body] = rows
      out.push(<div key={i} className="guideTable"><table>
        <thead><tr>{head.map((c, j) => <th key={j}>{inline(c)}</th>)}</tr></thead>
        <tbody>{body.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k}>{inline(c)}</td>)}</tr>)}</tbody>
      </table></div>)
      continue
    }
    const para = [line]
    for (i++; i < lines.length && lines[i].trim() && !/^(```|#|- |\|)/.test(lines[i]); i++) para.push(lines[i])
    out.push(<p key={i}>{inline(para.join(' '))}</p>)
  }
  return out
}
