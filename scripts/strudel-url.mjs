// SPDX-License-Identifier: AGPL-3.0-or-later
// Strudel wraps its clock asset URL in a second URL for Vite. Keep the
// inner expression for webpack's asset fingerprinting. The outer fallback
// must resolve in the browser, not to the build machine's file URL.
export default function strudelUrl(source) {
  return source.replace(/(new URL\("assets\/clockworker-[^"]+\.js",\s*import\.meta\.url\)\.href,\s*)import\.meta\.url/, '$1document.baseURI')
}
