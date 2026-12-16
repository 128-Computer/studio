// SPDX-License-Identifier: AGPL-3.0-or-later
// Three focused MCP Apps (SEP-1865) served by https://128.computer/mcp and
// isolated on https://play.128.computer:
//   1. Song Card   (ui://128-computer/song-v1.html   -> /mcp-studio)
//   2. Plugin Card (ui://128-computer/plugin-v1.html -> /mcp-plugin)
//   3. Mix Card    (ui://128-computer/mix-v2.html    -> /mcp-mix)

export const SONG_APP_URI = 'ui://128-computer/song-v1.html'
export const PLUGIN_APP_URI = 'ui://128-computer/plugin-v1.html'
export const MIX_APP_URI = 'ui://128-computer/mix-v2.html'
export const LEGACY_MIX_URIS = new Set(['ui://128-computer/mix-v1.html'])

export const LEGACY_SONG_URIS = new Set([
  'ui://128-computer/studio-v2.html',
  'ui://128-computer/mini-studio-v1.html',
])

export const MCP_APP_MIME = 'text/html;profile=mcp-app'

export const MCP_APP_CSP = {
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

export const MCP_APP_RESOURCE_META = {
  ui: {
    prefersBorder: false,
    domain: 'https://128.computer',
    csp: MCP_APP_CSP,
  },
  'openai/widgetDomain': 'https://128.computer',
}

function inlineToolMeta(resourceUri: string) {
  return {
    ui: {
      resourceUri,
      visibility: ['model', 'app'],
    },
    'openai/outputTemplate': resourceUri,
  }
}

export const SONG_TOOL_META = inlineToolMeta(SONG_APP_URI)
export const PLUGIN_TOOL_META = inlineToolMeta(PLUGIN_APP_URI)
export const MIX_TOOL_META = inlineToolMeta(MIX_APP_URI)

export type McpCardKind = 'song' | 'plugin' | 'mix'

const CARD_ROUTES: Record<McpCardKind, {route: string, height: number, title: string}> = {
  song: {route: '/mcp-studio', height: 570, title: '128 Computer Song'},
  plugin: {route: '/mcp-plugin', height: 420, title: '128 Computer Plugin Patch'},
  mix: {route: '/mcp-mix', height: 604, title: '128 Computer Mixer'},
}

export function buildMcpCardHtml(
  kind: McpCardKind = 'song',
  studioOrigin = 'https://play.128.computer',
): string {
  const spec = CARD_ROUTES[kind]
  const safeOrigin = JSON.stringify(studioOrigin.replace(/\/+$/, ''))
  const safeRoute = JSON.stringify(spec.route)
  const safeTitle = JSON.stringify(spec.title)
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${spec.title}</title>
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
    display: block; width: 100%; height: ${spec.height}px; border: 0;
    border-radius: 13px; background: transparent;
  }
  html[data-display="fullscreen"], html[data-display="fullscreen"] body { height: 100%; }
  html[data-display="fullscreen"] #studioFrame { height: 100vh; border-radius: 0; }
  #studioFrame[hidden], #fallback[hidden] { display: none; }
  #fallback {
    border: 1px solid var(--sep); border-radius: 13px;
    background: var(--bg); overflow: hidden;
  }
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
  .fbCode {
    margin: 0; padding: 10px 13px; max-height: 220px; overflow: auto;
    font: 12px/1.5 var(--mono); background: rgba(0,0,0,0.18); white-space: pre-wrap;
  }
</style>
</head>
<body>
<iframe id="studioFrame" allow="autoplay; clipboard-write" title="${spec.title}"></iframe>
<div id="fallback" hidden>
  <div class="fbHead">
    <div class="fbTitle">
      <strong id="fbSongTitle">Loading ${spec.title}…</strong>
      <span class="fbMeta" id="fbSongMeta">Preparing audio preview</span>
    </div>
    <button type="button" class="fbBtn" id="fbOpenBtn">Open in 128.computer ↗</button>
  </div>
  <pre class="fbCode" id="fbCode"></pre>
</div>
<script type="module">
const STUDIO_ORIGIN = ${safeOrigin};
const ROUTE = ${safeRoute};
const APP_TITLE = ${safeTitle};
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
  plugin: '',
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

function renderFallback() {
  if (!state.code) return;
  const title = (state.code.match(/^\\/\\/\\s*@title\\s+(.+)$/m)?.[1] || state.plugin || 'Untitled').trim();
  const bpm = (state.code.match(/^\\/\\/\\s*@bpm\\s+([\\d.]+)/m)?.[1] || '120').trim();
  document.getElementById('fbSongTitle').textContent = title;
  document.getElementById('fbSongMeta').textContent = [state.plugin, bpm + ' BPM'].filter(Boolean).join(' · ');
  document.getElementById('fbCode').textContent = state.code;
  if (usingFallback) {
    requestAnimationFrame(() => reportSize(fallback.getBoundingClientRect().height));
  }
}

function flushToStudio() {
  renderFallback();
  if (frameReady && frame.contentWindow && (state.code || state.plugin)) {
    frame.contentWindow.postMessage({
      type: '128:mcp-init',
      code: state.code || null,
      plugin: state.plugin || null,
      approvalUrl: state.approvalUrl || null,
      previewUrl: state.previewUrl || null,
      theme: hostTheme,
      canMessage: Boolean(hostCaps && hostCaps.message),
    }, childTargetOrigin);
  }
}

function ingestInput(args) {
  if (!args || typeof args !== 'object') return;
  let changed = false;
  if (typeof args.plugin === 'string' && args.plugin.trim()) {
    state.plugin = args.plugin.trim();
    changed = true;
  }
  if (typeof args.code === 'string' && args.code.trim()) {
    state.code = args.code;
    changed = true;
  }
  if (changed) flushToStudio();
}

function ingestResult(result) {
  if (!result || typeof result !== 'object') return;
  const data = result.structuredContent && typeof result.structuredContent === 'object'
    ? result.structuredContent
    : result;
  if (typeof data.plugin === 'string' && data.plugin.trim()) state.plugin = data.plugin.trim();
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
  openExternalUrl(state.approvalUrl || state.previewUrl || 'https://128.computer');
});

window.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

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
      const text = 'Focused on "' + data.track + '" (' + (data.trackId || '') + ', lines ' + (data.lines || '') + ') in "' + (data.title || 'song') + '" (' + (data.bpm || 120) + ' BPM):\\n' + (data.snippet || '');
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
  if (data.method === 'ping' || data.method === 'ui/resource-teardown') {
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

frame.src = STUDIO_ORIGIN + ROUTE;
setTimeout(() => {
  if (!frameReady) {
    usingFallback = true;
    frame.hidden = true;
    fallback.hidden = false;
    renderFallback();
  }
}, 4000);

if (window.openai) {
  if (window.openai.theme) applyContext({ theme: window.openai.theme });
  if (window.openai.toolInput) ingestInput(window.openai.toolInput);
  if (window.openai.toolOutput) ingestResult(window.openai.toolOutput);
}

sendRequest('ui/initialize', {
  protocolVersion: '2025-11-21',
  appInfo: { name: APP_TITLE, version: '1.0.0' },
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

export const SONG_APP_HTML = buildMcpCardHtml('song')
export const PLUGIN_APP_HTML = buildMcpCardHtml('plugin')
export const MIX_APP_HTML = buildMcpCardHtml('mix')

export function readMcpResource(uri: string) {
  if (uri === SONG_APP_URI || LEGACY_SONG_URIS.has(uri)) {
    return {uri, mimeType: MCP_APP_MIME, text: SONG_APP_HTML, _meta: MCP_APP_RESOURCE_META}
  }
  if (uri === PLUGIN_APP_URI) {
    return {uri, mimeType: MCP_APP_MIME, text: PLUGIN_APP_HTML, _meta: MCP_APP_RESOURCE_META}
  }
  if (uri === MIX_APP_URI || LEGACY_MIX_URIS.has(uri)) {
    return {uri, mimeType: MCP_APP_MIME, text: MIX_APP_HTML, _meta: MCP_APP_RESOURCE_META}
  }
  return null
}

export const mcpResources = [
  {
    uri: SONG_APP_URI,
    name: '128 Computer Song',
    description: 'Conversational song card with clip arrangement, hardware plugin rack and Strudel code cards.',
    mimeType: MCP_APP_MIME,
    _meta: MCP_APP_RESOURCE_META,
  },
  {
    uri: PLUGIN_APP_URI,
    name: '128 Computer Plugin Patch',
    description: 'Focused sound-design card showing one interactive hardware plugin face and its Strudel patch code.',
    mimeType: MCP_APP_MIME,
    _meta: MCP_APP_RESOURCE_META,
  },
  {
    uri: MIX_APP_URI,
    name: '128 Computer Mixer',
    description: 'Focused mixer card with per-track faders, stereo meters, Pan/Verb/Delay sends and Master bus.',
    mimeType: MCP_APP_MIME,
    _meta: MCP_APP_RESOURCE_META,
  },
]
