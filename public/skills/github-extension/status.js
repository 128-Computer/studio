// SPDX-License-Identifier: AGPL-3.0-or-later
const output = document.querySelector('#status')
try {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true})
  const origin = new URL(tab.url).origin
  if (origin === 'https://128.computer' || origin === 'http://localhost:3128') {
    const [{result}] = await chrome.scripting.executeScript({
      target: {tabId: tab.id}, world: 'MAIN',
      func: () => {
        const s = window.oneTwentyEight?.githubStatus?.()
        if (!s) return null
        return [s.connected === true, s.session === 'remembered', s.linked === true, s.hasTarget === true]
      },
    })
    if (result) {
      const [connected, remembered, linked, target] = result
      output.textContent = connected
        ? (remembered ? 'Sign-in remembered. You may need to reconnect. ' : 'Signed in. ') +
          (linked ? 'Saving updates the linked file.' : target ? 'A save destination is set.' : 'Choose a repository in Share → Save to GitHub.')
        : 'Signed out. Save to GitHub opens a page for you to commit the song.'
    }
  }
} catch {
  output.textContent = 'Open the studio and try again.'
}
