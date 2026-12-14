// This travels with the song even when an agent has no access to the guide.
export function productionPrompt(setup: string, brief = '') {
  const request = brief.trim()
  return [
    request && `My brief\n${request}`,
    setup,
    `Follow my brief and preserve what works. For setup use https://128.computer/SKILL.md and keep the chosen connection. https://128.computer/producer.txt is an identical plain-text fallback. Use $strudel-producer for a full song or one specialist for a focused edit. If unavailable, use the guidance here. Listen to the exact reference and audition samples in context. Keep a steady pulse, give each layer a job, carry an idea across transitions and change its second return. Check competing attacks, exposed parts and the busiest section. Tag custom drum cuts with drum, strokes inside a sample with drumSteps and separate roll hits with drumRoll starting at zero. Check the drummer on the fastest fill. Preserve dynamics. Compare revisions at matched levels. Use native audio input for recordings you can access. Describe only the sections you heard. If audio is unavailable, say what remains unheard. Meters alone cannot confirm how it sounds.`,
  ].filter(Boolean).join('\n\n')
}

export type SetupMode = 'folder' | 'browser' | 'chat'

export function setupPrompt(mode: SetupMode, brief: string) {
  const site = 'https://128.computer'
  const task = {
    folder: 'Only use files on my computer, never a temporary cloud folder. Help me choose a dedicated music folder and create it if needed. Prepare samples/, plugins/ and .128/ inside it. Write a fresh .js song at the folder root. Follow https://128.computer/SKILL.md to open the /local/<folder>/<song>#setup link in Chrome or Edge. Guide me through Choose the folder or Open a folder and let me grant access. Check .128/studio.json for the expected folder, source and song before continuing. With the folder song open, append analyze followed by a newline to .128/commands.jsonl and inspect commands.recent in .128/studio.json before rendering. If capabilities.strudel is 1, use the folder commands capabilities, instruments, methods, describe and listen. Preserve every existing file. Only with my consent, keep musical preferences, reference notes and feedback in .128/preferences.md, .128/references.md and .128/feedback.md.',
    browser: 'Use the 128 Computer tab I authorize. If the browser tool permits page JavaScript, inspect window.oneTwentyEight.help(), await oneTwentyEight.docs() and await oneTwentyEight.docs("skills"). Run await oneTwentyEight.ready() before oneTwentyEight.methods("filter"), oneTwentyEight.describe("lpf") or oneTwentyEight.instruments("electric guitar"). Create a separate draft with oneTwentyEight.create(code). Check oneTwentyEight.song().error and await oneTwentyEight.analyze() before rendering. Review the flagged bars, then use await oneTwentyEight.listen() for levels and drums.flags. Use await oneTwentyEight.audio("wav") for a recording if the tool can transfer audio. If the tab is unavailable, offer the 128 Computer connector before suggesting manual transfer.',
    chat: 'With the 128 Computer connector (https://128.computer/mcp) start with get_started, compose the complete song and call create_song with your display name. If create_song is missing, point me to https://128.computer/guide/agent#remote-mcp to refresh or add the connector, or hand me a complete .js file right away so I can drag it straight onto https://128.computer (and mention that connecting a local folder with Claude Code, Codex or Cursor gives the smoothest live-reload experience). Use connect_studio only for an existing song. Show only the approval URL and keep session private. After I approve, use studio_status for the opening WAV and levels. Request another bar with studio_request action audio. If audio is unavailable use format summary and say what you could measure. Use propose_edit for revisions. Only use preview_song if I ask for a shareable guest link. Without MCP, attach a complete .js file I can drag onto https://128.computer; if you cannot attach a file, return a single JavaScript code block I can paste into New song → Paste AI reply → Open song. Include // @title, // @genre, // @bpm, // @key, // @bars and // @section 1 Intro. Use setcpm(bpm/4) with the numeric tempo. Give each instrument its own label, as in kick: s("step*4").bank("room_takes") with // @uses room-takes in the header. Do not claim to have accessed my browser.',
  }[mode]
  return productionPrompt([
    `Help me get started on ${site} and make my first Strudel song. Work with the hosted site. No local server or repository is needed.`,
    `For technical details look up ${site}/llms-full.txt, ${site}/sounds.txt or ${site}/strudel-reference.json as needed.`,
    task,
    'If I have not described the music yet, ask for a reference and what I like about it. Keep my work private. Do not publish, play aloud or install software without asking.',
  ].join('\n\n'), brief)
}

// This handoff carries the idea, never the current song, session or an absolute path.
export function firstSongPrompt(idea: string, folder?: string) {
  return [
    folder
      ? 'Read https://128.computer/SKILL.md and make a fast, playable 8–16 bar Strudel starter song.'
      : 'If you have the 128 Computer MCP connector, call get_started right away (skip fetching SKILL.md); otherwise read https://128.computer/SKILL.md. Make a fast, playable 8–16 bar Strudel starter song in one pass (do not fetch extra docs or boot Python/Code Interpreter).',
    idea.trim() || 'Make an eight-bar house beat with soft piano at bar 3.',
    folder
      ? 'Use my connected music folder ' + JSON.stringify(folder) + '. If you cannot write there, tell me before using another location.'
      : 'If you can write on my computer (Claude Code, Codex, Cursor), write <slug>.js in my music folder and open the #setup link. Otherwise call create_song via the 128 Computer MCP connector (get_started, then create_song) or POST https://128.computer/api/v1 if you have HTTP access.',
    'Give me the one-click link or next step to open it. Show only the approval link for a live session. Keep session keys private.',
    folder
      ? ''
      : 'Without live create_song, HTTP or local disk access, output one complete ```js song block immediately in chat (include one slider() control; never boot a Python container just to make a file), then in 2 short plain-English bullets tell me: (1) copy this reply and paste it back into 128 Computer (or press Cmd+V / Ctrl+V anywhere on https://128.computer) to hear and mix it right now, and (2) for live automatic updates, connect a local folder with Claude Code, Codex or Cursor (or add live chat at https://128.computer/guide/agent#remote-mcp).',
    'Name one bar to listen for and one slider or track mute to try. Keep my originals intact. Do not publish or play aloud.',
  ].filter(Boolean).join(' ')
}

export function chatLaunchUrls(prompt: string) {
  const q = encodeURIComponent(prompt)
  return {
    claude: 'https://claude.ai/new?q=' + q,
    chatgpt: 'https://chatgpt.com/?q=' + q,
  }
}
