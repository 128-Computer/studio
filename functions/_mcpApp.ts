// SPDX-License-Identifier: AGPL-3.0-or-later
// MCP Apps (SEP-1865) UI resource served by https://128.computer/mcp.
// Bridges the host chat (ChatGPT, Claude, Antigravity, VS Code) to the isolated
// Mini Studio running on https://play.128.computer/mcp-studio, with an inline
// fallback view for offline or frame-restricted clients.

export const MINI_STUDIO_URI = 'ui://128-computer/studio-v2.html'
export const LEGACY_MINI_STUDIO_URI = 'ui://128-computer/mini-studio-v1.html'
export const MINI_STUDIO_MIME = 'text/html;profile=mcp-app'

export const MINI_STUDIO_CSP = {
  frameDomains: ['https://play.128.computer'],
  resourceDomains: [
    'https://play.128.computer',
    'https://128.computer',
    'https://128-computer.github.io',
    'https://raw.githubusercontent.com',
    'https://cdn.jsdelivr.net',
  ],
  connectDomains: [
    'https://play.128.computer',
    'https://128.computer',
    'https://128-computer.github.io',
    'https://raw.githubusercontent.com',
    'https://cdn.jsdelivr.net',
  ],
}

export const MINI_STUDIO_RESOURCE_META = {
  ui: {
    prefersBorder: false,
    domain: 'https://128.computer',
    csp: MINI_STUDIO_CSP,
  },
  'openai/widgetDomain': 'https://128.computer',
}

export const MINI_STUDIO_TOOL_META = {
  ui: {
    resourceUri: MINI_STUDIO_URI,
    visibility: ['model', 'app'],
  },
  'openai/outputTemplate': MINI_STUDIO_URI,
}

export const MINI_STUDIO_PANE_META = {
  ...MINI_STUDIO_TOOL_META,
  'com.google.antigravity/ui': {
    entrypoints: [
      {type: 'aux_pane', title: '128 Mini Studio'},
    ],
  },
}

export function buildMiniStudioHtml(studioOrigin = 'https://play.128.computer'): string {
  const safeOrigin = JSON.stringify(studioOrigin.replace(/\/+$/, ''))
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>128 Computer Mini Studio</title>
<style>
  :root {
    color-scheme: dark light;
    --bg: var(--color-background-primary, #17171a);
    --bg-2: var(--color-background-secondary, #222228);
    --fg: var(--color-text-primary, #f2f2f4);
    --fg-2: var(--color-text-secondary, #9e9ea8);
    --sep: var(--color-border-primary, rgba(255,255,255,0.12));
    --accent: #0a84ff;
    --font: var(--font-sans, -apple-system, BlinkMacSystemFont, "Inter", system-ui, sans-serif);
    --mono: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; background: transparent;
    color: var(--fg); font: 13px/1.4 var(--font);
    overflow: hidden;
  }
  #studioFrame {
    display: block; width: 100%; height: 620px; border: 0;
    border-radius: 13px; background: transparent;
  }
  html[data-display="fullscreen"], html[data-display="fullscreen"] body {
    height: 100%;
  }
  html[data-display="fullscreen"] #studioFrame {
    height: 100vh; border-radius: 0;
  }
  #studioFrame[hidden] { display: none; }
  #fallback {
    border: 1px solid var(--sep); border-radius: 13px;
    background: var(--bg); overflow: hidden;
  }
  #fallback[hidden] { display: none; }
  .fbHead {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    padding: 11px 13px; border-bottom: 1px solid var(--sep); flex-wrap: wrap;
  }
  .fbTitle { display: grid; gap: 2px; min-width: 0; }
  .fbTitle strong { font-size: 14.5px; }
  .fbMeta { font-size: 11.5px; color: var(--fg-2); }
  .fbBtn {
    height: 30px; padding: 0 11px; border-radius: 8px; border: 1px solid var(--sep);
    background: var(--accent); color: #fff; font: 600 12px/1 var(--font);
    cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 5px;
  }
  .fbRack {
    display: flex; flex-wrap: wrap; gap: 5px; padding: 8px 13px;
    border-bottom: 1px solid var(--sep); font-size: 11.5px;
  }
  .fbChip {
    padding: 2px 8px; border-radius: 6px; background: var(--bg-2); border: 1px solid var(--sep);
  }
  .fbTracks { display: grid; }
  .fbTrack {
    display: flex; align-items: center; justify-content: space-between;
    padding: 7px 13px; border-bottom: 1px solid var(--sep); font-size: 12.5px;
  }
  .fbCode {
    margin: 0; padding: 10px 13px; max-height: 210px; overflow: auto;
    font: 12px/1.5 var(--mono); background: rgba(0,0,0,0.18); white-space: pre-wrap;
  }
</style>
</head>
<body>
<iframe id="studioFrame" allow="autoplay; clipboard-write" title="128 Computer Mini Studio"></iframe>
<div id="fallback" hidden>
  <div class="fbHead">
    <div class="fbTitle">
      <strong id="fbSongTitle">Loading 128 Mini Studio…</strong>
      <span class="fbMeta" id="fbSongMeta">Preparing tracks and plugins</span>
    </div>
    <button type="button" class="fbBtn" id="fbOpenBtn">Open in 128.computer ↗</button>
  </div>
  <div class="fbRack" id="fbRack" hidden></div>
  <div class="fbTracks" id="fbTracks"></div>
  <pre class="fbCode" id="fbCode"></pre>
</div>
<script type="module">
const STUDIO_ORIGIN = ${safeOrigin};
const ALLOWED_LINK = /^https:\\/\\/(?:play\\.)?128\\.computer(?:\\/|$|#)/;
const frame = document.getElementById('studioFrame');
const fallback = document.getElementById('fallback');

let nextId = 1;
const pending = new Map();
let hostCaps = {};
let hostTheme = 'dark';
let frameReady = false;
let childTargetOrigin = '*';
let usingFallback = false;

const state = {
  code: '',
  approvalUrl: '',
  previewUrl: '',
};

function postHost(msg) {
  if (window.parent && window.parent !== window) {
    window.parent.postMessage(msg, '*');
  }
}

function sendNotification(method, params = {}) {
  postHost({ jsonrpc: '2.0', method, params });
}

function sendRequest(method, params = {}) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Timeout waiting for ' + method));
    }, 6000);
    pending.set(id, { resolve, reject, timer });
    postHost({ jsonrpc: '2.0', id, method, params });
  });
}

function reportSize(h) {
  const height = Math.max(180, Math.min(780, Math.ceil(h)));
  const width = Math.ceil(document.documentElement.clientWidth || 640);
  sendNotification('ui/notifications/size-changed', { width, height });
}

function applyContext(ctx) {
  if (!ctx || typeof ctx !== 'object') return;
  if (ctx.displayMode === 'fullscreen' || ctx.displayMode === 'inline' || ctx.displayMode === 'pip') {
    document.documentElement.dataset.display = ctx.displayMode;
  }
  if (ctx.theme === 'light' || ctx.theme === 'dark') {
    hostTheme = ctx.theme;
    document.documentElement.dataset.theme = ctx.theme;
    if (frameReady && frame.contentWindow) {
      frame.contentWindow.postMessage({ type: '128:mcp-theme', theme: hostTheme }, childTargetOrigin);
    }
  }
  const vars = ctx.styles && ctx.styles.variables;
  if (vars && typeof vars === 'object') {
    for (const [k, v] of Object.entries(vars)) {
      if (typeof k === 'string' && k.startsWith('--') && typeof v === 'string') {
        document.documentElement.style.setProperty(k, v);
      }
    }
  }
}

function parseQuick(code) {
  const title = (code.match(/^\\/\\/\\s*@title\\s+(.+)$/m)?.[1] || 'Untitled').trim();
  const bpm = (code.match(/^\\/\\/\\s*@bpm\\s+([\\d.]+)/m)?.[1] || code.match(/setcpm\\(\\s*([\\d.]+)\\s*\\/\\s*4/)?.[1] || '120').trim();
  const genre = (code.match(/^\\/\\/\\s*@genre\\s+(.+)$/m)?.[1] || '').trim();
  const bars = (code.match(/^\\/\\/\\s*@bars\\s+(\\d+)/m)?.[1] || '16').trim();
  const uses = [...code.matchAll(/^\\/\\/\\s*@uses\\s+(.+)$/gm)].flatMap(m => m[1].trim().split(/[\\s,]+/)).filter(Boolean);
  const tracks = [];
  const lines = code.split('\\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(_?[A-Za-z]\\w*)\\s*:(?!:)/);
    if (m && !/^(https?|const|let|var|return|default|case)$/.test(m[1])) {
      const prev = i > 0 && /^\\/\\/\\s*(?!@)(.+)$/.exec(lines[i - 1]);
      tracks.push({ id: m[1].replace(/^_/, ''), name: prev ? prev[1].trim() : m[1].replace(/^_/, '') });
    }
  }
  return { title, bpm, genre, bars, uses, tracks };
}

function renderFallback() {
  if (!state.code) return;
  const info = parseQuick(state.code);
  document.getElementById('fbSongTitle').textContent = info.title;
  document.getElementById('fbSongMeta').textContent = [info.genre, info.bpm + ' BPM', info.bars + ' bars', info.tracks.length + ' tracks'].filter(Boolean).join(' · ');
  const rack = document.getElementById('fbRack');
  rack.replaceChildren();
  if (info.uses.length) {
    rack.hidden = false;
    for (const u of info.uses) {
      const span = document.createElement('span');
      span.className = 'fbChip';
      span.textContent = u;
      rack.appendChild(span);
    }
  } else {
    rack.hidden = true;
  }
  const list = document.getElementById('fbTracks');
  list.replaceChildren();
  for (const t of info.tracks) {
    const row = document.createElement('div');
    row.className = 'fbTrack';
    const b = document.createElement('strong');
    b.textContent = t.name;
    const tag = document.createElement('span');
    tag.className = 'fbMeta';
    tag.textContent = t.id;
    row.append(b, tag);
    list.appendChild(row);
  }
  document.getElementById('fbCode').textContent = state.code;
  if (usingFallback) {
    requestAnimationFrame(() => reportSize(fallback.getBoundingClientRect().height));
  }
}

function flushToStudio() {
  renderFallback();
  if (frameReady && frame.contentWindow && state.code) {
    frame.contentWindow.postMessage({
      type: '128:mcp-init',
      code: state.code,
      approvalUrl: state.approvalUrl || null,
      previewUrl: state.previewUrl || null,
      theme: hostTheme,
      canMessage: Boolean(hostCaps && hostCaps.message),
    }, childTargetOrigin);
  }
}

function ingestInput(args) {
  if (!args || typeof args !== 'object') return;
  if (typeof args.code === 'string' && args.code.trim()) {
    state.code = args.code;
    flushToStudio();
  }
}

function ingestResult(result) {
  if (!result || typeof result !== 'object') return;
  const data = result.structuredContent && typeof result.structuredContent === 'object'
    ? result.structuredContent
    : result;
  if (typeof data.code === 'string' && data.code.trim()) state.code = data.code;
  if (typeof data.url === 'string') {
    if (data.url.includes('#connect=')) state.approvalUrl = data.url;
    else state.previewUrl = data.url;
  }
  if (typeof data.previewUrl === 'string') state.previewUrl = data.previewUrl;
  flushToStudio();
}

function openExternalUrl(url) {
  if (typeof url !== 'string' || !ALLOWED_LINK.test(url)) return;
  sendRequest('ui/open-link', { url }).catch(() => {
    if (window.openai && typeof window.openai.openExternal === 'function') {
      window.openai.openExternal({ href: url });
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  });
}

document.getElementById('fbOpenBtn').addEventListener('click', () => {
  const target = state.approvalUrl || state.previewUrl || 'https://128.computer';
  openExternalUrl(target);
});

window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  // Messages from the isolated play.128.computer/mcp-studio guest frame
  if (event.source === frame.contentWindow && (event.origin === STUDIO_ORIGIN || event.origin === 'null')) {
    childTargetOrigin = event.origin === STUDIO_ORIGIN ? STUDIO_ORIGIN : '*';
    if (data.type === '128:mcp-ready') {
      frameReady = true;
      usingFallback = false;
      fallback.hidden = true;
      frame.hidden = false;
      flushToStudio();
      return;
    }
    if (data.type === '128:mcp-resize' && typeof data.height === 'number') {
      const h = Math.max(180, Math.min(780, Math.ceil(data.height)));
      frame.style.height = h + 'px';
      reportSize(h);
      return;
    }
    if (data.type === '128:mcp-open' && typeof data.url === 'string') {
      openExternalUrl(data.url);
      return;
    }
    if (data.type === '128:mcp-context' && typeof data.track === 'string') {
      const label = (data.title ? data.title + ' · ' : '') + data.track;
      const text = 'Focused on track "' + data.track + '" (' + (data.trackId || '') + ', lines ' + (data.lines || '') + ') in "' + (data.title || 'song') + '" (' + (data.bpm || 120) + ' BPM):\\n' + (data.snippet || '');
      sendRequest('ui/update-model-context', {
        content: [{
          type: 'text',
          text,
          _meta: { 'com.google.antigravity/ui': { label } },
        }],
      }).catch(() => {});
      return;
    }
    if (data.type === '128:mcp-ask' && typeof data.prompt === 'string') {
      const prompt = data.prompt.slice(0, 500);
      sendRequest('ui/message', {
        role: 'user',
        content: [{ type: 'text', text: prompt }],
      }).catch(() => {
        if (window.openai && typeof window.openai.sendFollowUpMessage === 'function') {
          window.openai.sendFollowUpMessage({ prompt });
        }
      });
      return;
    }
    return;
  }

  // JSON-RPC 2.0 messages from the MCP Apps host
  if (data.jsonrpc !== '2.0') return;
  if (data.id !== undefined && ('result' in data || 'error' in data)) {
    const entry = pending.get(data.id);
    if (entry) {
      clearTimeout(entry.timer);
      pending.delete(data.id);
      if ('error' in data) entry.reject(data.error);
      else entry.resolve(data.result);
    }
    return;
  }
  if (data.method === 'ping') {
    if (data.id !== undefined) postHost({ jsonrpc: '2.0', id: data.id, result: {} });
    return;
  }
  if (data.method === 'ui/resource-teardown') {
    if (data.id !== undefined) postHost({ jsonrpc: '2.0', id: data.id, result: {} });
    return;
  }
  if (data.method === 'ui/notifications/tool-input') {
    ingestInput(data.params && (data.params.arguments || data.params));
    return;
  }
  if (data.method === 'ui/notifications/tool-result') {
    ingestResult(data.params);
    return;
  }
  if (data.method === 'ui/notifications/host-context-changed') {
    applyContext(data.params);
  }
});

// Boot the isolated guest Mini Studio frame
frame.src = STUDIO_ORIGIN + '/mcp-studio';
setTimeout(() => {
  if (!frameReady) {
    usingFallback = true;
    frame.hidden = true;
    fallback.hidden = false;
    renderFallback();
  }
}, 3200);

// ChatGPT window.openai immediate hydration if present
if (window.openai) {
  if (window.openai.theme) applyContext({ theme: window.openai.theme });
  if (window.openai.toolInput) ingestInput(window.openai.toolInput);
  if (window.openai.toolOutput) ingestResult(window.openai.toolOutput);
}

// Standard MCP Apps handshake
sendRequest('ui/initialize', {
  protocolVersion: '2025-11-21',
  appInfo: { name: '128 Computer Mini Studio', version: '1.0.0' },
  appCapabilities: {},
}).then((res) => {
  if (res && typeof res === 'object') {
    hostCaps = res.hostCapabilities || {};
    applyContext(res.hostContext || res);
  }
  sendNotification('ui/notifications/initialized', {});
  flushToStudio();
}).catch(() => {
  flushToStudio();
});
</script>
</body>
</html>`
}

export const MINI_STUDIO_HTML = buildMiniStudioHtml()

export const mcpResources = [
  {
    uri: MINI_STUDIO_URI,
    name: '128 Computer Mini Studio',
    description: 'Interactive track rack, plugin strip, macro sliders, WebAudio preview and Strudel code editor.',
    mimeType: MINI_STUDIO_MIME,
    _meta: MINI_STUDIO_RESOURCE_META,
  },
]
