'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useState} from 'react'
import {Button as RACButton, Dialog, DialogTrigger} from 'react-aria-components'
import {toast} from 'sonner'
import Icon from '../Icon'
import {Button, Popover, Tooltip} from '../ui'
import {useGitHub} from '../../lib/github/client'
import {isSynced, useLink} from '../../lib/github/linked'
import * as folder from '../../lib/storage/folder'
import {isLocal} from '../../lib/storage/localSongs'

type Props = {
  slug: string
  code: string
  edited: boolean
  canSave: boolean
  saveTo?: string | null
  onSave: () => void
  onExport: (id: string) => void
  onFolderCopy?: (name: string) => Promise<unknown>
  onHistory?: (() => void) | null
}

export default function SaveSyncMenu({slug, code, edited, canSave, saveTo, onSave, onExport, onFolderCopy, onHistory}: Props) {
  const [open, setOpen] = useState(false)
  const [synced, setSynced] = useState<boolean | null>(null)
  const [copying, setCopying] = useState(false)
  const link = useLink(slug)
  const {identity} = useGitHub()
  const f = folder.useFolder()

  useEffect(() => {
    if (!link) { setSynced(null); return }
    let cancelled = false
    isSynced(code, link).then(ok => { if (!cancelled) setSynced(ok) }).catch(() => { if (!cancelled) setSynced(false) })
    return () => { cancelled = true }
  }, [code, link])

  const inFolder = folder.isFolderId(slug)
  const inBrowser = isLocal(slug)
  const fileName = inFolder ? `${folder.slugOf(slug)}.js` : `${slug}.js`
  const unpushed = !!link && synced === false
  const cloudSynced = !!link && synced === true

  const localTitle = saveTo || (canSave ? 'songs/' : 'This browser')
  const localDetail = saveTo
    ? `${saveTo}/${fileName}`
    : canSave
      ? `songs/${slug}.js`
      : 'Saved only in this browser'

  const pillIcon = link ? 'github' : (saveTo || canSave) ? 'folder' : 'save'
  const pillLabel = cloudSynced
    ? 'Synced'
    : unpushed
      ? 'Push'
      : saveTo || (canSave ? 'songs/' : 'Local')
  const pillTip = cloudSynced
    ? `Synced to GitHub (${link!.owner}/${link!.repo}) · click for storage options`
    : unpushed
      ? `Unpushed changes for ${link!.owner}/${link!.repo} · click to push`
      : saveTo
        ? `Saved in local folder ${saveTo}/ · click to back up to GitHub`
        : canSave
          ? 'Saved in local songs/ · click to back up to GitHub'
          : 'Saved only in this browser · click to save to GitHub or a folder'

  const githubUrl = link
    ? `https://github.com/${link.owner}/${link.repo}/blob/${encodeURIComponent(link.branch)}/${link.path.split('/').map(encodeURIComponent).join('/')}`
    : null

  const copyToFolder = async () => {
    if (!onFolderCopy || f.status !== 'open') return
    setCopying(true)
    try {
      await onFolderCopy(f.name)
      setOpen(false)
    } catch (e) {
      toast.error("Couldn't save a folder copy", {description: String((e as any)?.message ?? e)})
    } finally {
      setCopying(false)
    }
  }

  const popover = (
    <Popover placement="bottom end" className="saveSyncPopover">
      <Dialog className="saveSyncDialog" aria-label="Where this song is saved">
        <header>
          <h2>Where this song lives</h2>
        </header>

        <div className="saveSyncCard">
          <span className="saveSyncIcon"><Icon name={saveTo || canSave ? 'folder' : 'save'} size={15}/></span>
          <div className="saveSyncInfo">
            <div className="saveSyncRow">
              <b>{localTitle}</b>
              <span className={'saveSyncBadge ' + (edited ? 'warn' : 'ok')}>{edited ? 'Unsaved' : 'Saved'}</span>
            </div>
            <small title={localDetail}>{localDetail}</small>
          </div>
          {edited && (
            <Button small variant="primary" onPress={() => { onSave(); setOpen(false) }}>Save</Button>
          )}
        </div>

        <div className="saveSyncCard cloud">
          <span className="saveSyncIcon"><Icon name="github" size={15}/></span>
          <div className="saveSyncInfo">
            <div className="saveSyncRow">
              <b>GitHub</b>
              {cloudSynced && <span className="saveSyncBadge ok">Synced</span>}
              {unpushed && <span className="saveSyncBadge warn">Unpushed</span>}
              {!link && <span className="saveSyncBadge muted">Not saved</span>}
            </div>
            {link ? (
              <small title={`${link.owner}/${link.repo} · ${link.path}`}>{link.owner}/{link.repo} · {link.path}</small>
            ) : identity ? (
              <small>Signed in as @{identity.login} · not backed up to GitHub yet</small>
            ) : (
              <small>Back up and sync this song across devices</small>
            )}
          </div>
          <div className="saveSyncActions">
            <Button
              small
              variant={unpushed || !link ? 'primary' : 'default'}
              onPress={() => { setOpen(false); onExport('github') }}
            >
              {unpushed ? 'Push to GitHub…' : link ? 'Sync…' : 'Save to GitHub…'}
            </Button>
            {githubUrl && (
              <a className="saveSyncLink" href={githubUrl} target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>
            )}
          </div>
        </div>

        {inBrowser && f.status === 'open' && onFolderCopy && (
          <Button small className="saveSyncFull" isDisabled={copying} onPress={copyToFolder}>
            <Icon name="folder" size={14}/>Save copy to {f.name}/
          </Button>
        )}

        <footer className="saveSyncFoot">
          <Button small variant="quiet" onPress={() => { setOpen(false); onExport('js') }}><Icon name="download" size={13}/>Download .js</Button>
          <Button small variant="quiet" onPress={() => { setOpen(false); onExport('zip') }}>Export .zip</Button>
          {onHistory && <Button small variant="quiet" onPress={() => { setOpen(false); onHistory() }}><Icon name="clock" size={13}/>History</Button>}
        </footer>
      </Dialog>
    </Popover>
  )

  if (edited) {
    return (
      <div className="saveSplit" role="group" aria-label="Save and sync">
        <Button onPress={onSave} tooltip={saveTo ? `Save to ${saveTo}/` : canSave ? 'Save to songs/' : 'Download the song file'} shortcut="⌘ S">
          <Icon name={canSave || saveTo ? 'save' : 'download'} size={15}/>
          <span>Save</span>
        </Button>
        <DialogTrigger isOpen={open} onOpenChange={setOpen}>
          <Tooltip content="Storage & GitHub sync">
            <RACButton className="button saveSplitMenu" aria-label="Where this song is saved">
              <Icon name="chevronDown" size={12}/>
            </RACButton>
          </Tooltip>
          {popover}
        </DialogTrigger>
      </div>
    )
  }

  return (
    <DialogTrigger isOpen={open} onOpenChange={setOpen}>
      <Tooltip content={pillTip}>
        <RACButton className="button saveSyncBtn" data-sync={cloudSynced ? 'synced' : unpushed ? 'unpushed' : 'local'} aria-label="Where this song is saved">
          <Icon name={pillIcon} size={14}/>
          <span className="saveSyncLabel">{pillLabel}</span>
          {unpushed && <i className="saveSyncDot" aria-hidden="true"/>}
          <Icon name="chevronDown" size={11} className="saveSyncChevron"/>
        </RACButton>
      </Tooltip>
      {popover}
    </DialogTrigger>
  )
}
