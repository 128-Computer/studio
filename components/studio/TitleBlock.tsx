'use client'
import {useSongDrag} from './SongDrag'
// The song's title in the toolbar, with genre and key under it. Double-click
// any of them to edit it in place; the change is written to the song's
// `// @title`, `// @genre` or `// @key` line. Right-click for the same edits.
import {useEffect, useRef, useState} from 'react'
import {NavLink, InlineEdit, contextMenu} from '../ui'
import {DOWNLOAD_SHORTCUT} from './shortcutList'

const LABELS = {title: 'Song title', genre: 'Genre', key: 'Key'}

export default function TitleBlock({librarySong, original, onOriginal, meta, edited, onMeta, titleEdit, onDuplicate, onExport}) {
  const drag = useSongDrag()
  const [editing, setEditing] = useState(null) // 'title' | 'genre' | 'key'
  const seen = useRef(titleEdit)
  useEffect(() => { if (titleEdit !== seen.current) { seen.current = titleEdit; setEditing('title') } }, [titleEdit])
  useEffect(() => setEditing(null), [meta.slug])

  const field = key => editing === key
    ? <InlineEdit key={key} value={meta[key] ?? ''} label={LABELS[key]} placeholder={key === 'key' ? 'Key, like A minor' : LABELS[key]} allowEmpty={key !== 'title'}
      onCommit={v => { setEditing(null); onMeta?.(key, v) }} onCancel={() => setEditing(null)}/>
    : meta[key] ? <span className="titleField" onDoubleClick={() => setEditing(key)} title={`Double-click to edit the ${LABELS[key].toLowerCase()}`}>{meta[key]}</span> : null

  const menu = contextMenu(() => [
    {label: 'Rename', onAction: () => setEditing('title')},
    {label: meta.genre ? 'Edit genre' : 'Add genre', onAction: () => setEditing('genre')},
    {label: meta.key ? 'Edit key' : 'Add key', onAction: () => setEditing('key')},
    '-',
    onDuplicate && {label: librarySong ? 'Remix' : 'Duplicate', onAction: onDuplicate},
    ...drag.menu(meta),
    onExport && {label: 'Download .js', shortcut: DOWNLOAD_SHORTCUT, onAction: () => onExport('js')},
    onExport && {label: 'Copy listening link', onAction: () => onExport('link')},
  ], {label: 'Song'})

  const sub = [field('genre'), field('key')].filter(Boolean)
  return <div className="titleBlock" {...menu}>
    <h1 {...(editing ? {} : drag.source(meta))} onDoubleClick={() => setEditing('title')} title={editing === 'title' ? undefined : 'Double-click to rename'}>{field('title') ?? meta.title}</h1>
    <p className={editing === 'genre' || editing === 'key' ? 'editing' : undefined}>
      {edited ? <span className="edited">Edited · </span> : null}
      {original && !editing
        ? <NavLink className="remixSource" href={'/s/' + original.slug} onOpen={onOriginal} title={'Open ' + original.title}>Remix of {original.title}</NavLink>
        : sub.map((el, i) => <span key={i}>{i ? ' · ' : ''}{el}</span>)}
    </p>
  </div>
}
