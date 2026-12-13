// The right-click menu for a track, shared by the arrangement, the mixer and
// the code cards. Mix moves (solo, mute, knobs) go to the engine; renames,
// copies and deletes are written into the code through `actions`.
import * as engine from '../../lib/audio/engine'

export function trackMenu({t, id, mix = {}, actions, onRename, onShowCode, codeShown, resetKnobs}: {t: Partial<import('../../lib/contracts').Track>, id: string, mix?: import('../../lib/contracts').Mix[string], actions: {duplicateTrack: Function, deleteTrack: Function}, onRename?: () => void, onShowCode?: () => void, codeShown?: boolean, resetKnobs?: boolean}) {
  const inCode = t?.start != null
  return [
    inCode && onRename && {label: 'Rename', onAction: onRename},
    {label: 'Solo', checked: !!mix.solo, onAction: () => engine.setMix(id, {solo: !mix.solo})},
    {label: t?.muted ? 'Muted in code' : 'Mute', checked: !!(mix.mute || t?.muted), disabled: t?.muted && !mix.mute, onAction: () => engine.setMix(id, {mute: !mix.mute})},
    resetKnobs && {label: 'Reset knobs', disabled: mix.pan == null && mix.room == null && mix.delay == null && (mix.gain ?? 1) === 1,
      onAction: () => engine.setMix(id, {pan: null, room: null, delay: null, gain: 1})},
    inCode && onShowCode && {label: codeShown ? 'Hide code' : 'Show code', onAction: onShowCode},
    '-',
    inCode && actions && {label: 'Duplicate track', onAction: () => actions.duplicateTrack(t)},
    '-',
    inCode && actions && {label: 'Delete track', danger: true, onAction: () => actions.deleteTrack(t)},
  ]
}
