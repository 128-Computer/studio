// SPDX-License-Identifier: AGPL-3.0-or-later
import Icon from '../Icon'
import {Button, IconButton} from '../ui'

type Props = {
  variant: 'card' | 'row' | 'player' | 'newest'
  title?: string
  loading: boolean
  playing: boolean
  shortcut?: string
  onPress: () => void
}

export default function PreviewButton({variant, title, loading, playing, shortcut, onPress}: Props) {
  const action = loading ? 'Cancel loading' : playing ? 'Pause' : 'Play'
  const size = variant === 'card' ? 16 : variant === 'player' ? 17 : 13
  const icon = loading
    ? <span className="previewSpinner" aria-hidden="true" style={{width: size, height: size}}/>
    : <Icon name={playing ? 'pause' : 'play'} size={size}/>

  if (variant === 'newest') return <Button variant="primary" onPress={onPress}
    aria-label={loading ? 'Cancel loading newest song' : undefined}>
    {icon}{loading ? 'Loading…' : playing ? 'Pause newest' : 'Play newest'}
  </Button>

  const card = variant === 'card'
  return <IconButton plain={card} className={card ? 'songCardPlay' : undefined}
    label={title ? action + ' ' + title : action} tooltip={variant === 'row' ? false : action}
    shortcut={shortcut} placement="top" onPress={onPress}>
    {icon}
  </IconButton>
}
