export const DOWNLOAD_SHORTCUT = 'Ctrl+D'

export const SHORTCUTS: [string, [string, string][]][] = [
  ['Playback', [
    ['Space', 'Play / pause'], ['⌘.', 'Stop and go to start'], ['↵', 'Go to start'],
    ['← →', 'Back / forward one bar'], ['⇧← ⇧→', 'Previous / next section'], ['L', 'Loop the current section'],
  ]],
  ['Tracks', [
    ['A', 'Volume automation in Visual'], ['↑ ↓', 'Select track'], ['M', 'Mute selected track'], ['S', 'Solo selected track'],
    ['⇧M', 'Clear all mutes and solos'], ['⌫', 'Delete selected track'], ['⌘⇧↵', 'Play just this track, looping'], ['Esc', 'Deselect, or back to the full mix'],
  ]],
  ['Song', [
    ['F1', 'Show help for the current call'], ['Esc', 'Leave the code editor'], ['⌘↵', 'Run your changes'], ['⌥↵', 'Play the selected code, looping'], ['⌘S', 'Save to songs folder'], [DOWNLOAD_SHORTCUT, 'Download Strudel code (.js)'], ['⌥↑ ⌥↓', 'Previous / next song'],
  ]],
  ['Window', [
    ['⌘1–3', 'Visual, Mix, Code'], ['⌘4', 'Show / hide the terminal'], ['⌘0', 'Show / hide sidebar'], ['V', 'Open visuals window'], ['W', 'Show / hide widgets in the code'], ['?', 'Show shortcuts'], ['⌘,', 'Settings'],
  ]],
]
