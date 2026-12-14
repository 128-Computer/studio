// SPDX-License-Identifier: AGPL-3.0-or-later
// Who made a song, from its header: `// @by Sam Rivera, Claude Opus 5.5
// (arrangement), GPT-6.3 (Codex)`. Names are split on commas, "&", "+" and
// " with "; a trailing (note) is the role or the tool. Known model names are
// marked as AI and given their maker, so the studio can credit them.
const MAKERS = [
  ['Anthropic', /\b(claude|opus|sonnet|haiku|fable)\b/i],
  ['OpenAI', /\b(gpt[-\s]?\d|gpt\b|chatgpt|codex|o[1-9](-mini|-pro)?\b|openai)/i],
  ['Google', /\b(gemini|gemma|bard|lyria|deepmind|google ai)\b/i],
  ['Meta', /\b(llama|meta ai)\b/i],
  ['Mistral', /\b(mistral|mixtral|codestral|magistral)\b/i],
  ['xAI', /\bgrok\b/i],
  ['DeepSeek', /\bdeepseek\b/i],
  ['Alibaba', /\b(qwen)\b/i],
  ['Moonshot', /\bkimi\b/i],
  // Antigravity can run other makers' models. Prefer any named model above.
  ['Google', /\bantigravity\b/i],
] as const

export type Maker = typeof MAKERS[number][0]

// Preserve separators and roles when rendering the original byline with inline marks.
export function creditParts(by: string) {
  return String(by).split(/(\s*(?:,|&|\+|\bwith\b|;)\s*)/i).map((text, i) => {
    const part = text.trim()
    if (i % 2 || !part) return {text, credit: null}
    const m = part.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
    const name = (m ? m[1] : part).trim(), note = m?.[2]?.trim() || ''
    const maker = MAKERS.find(([provider, re]) => provider.toLowerCase() === name.toLowerCase() || re.test(name) || re.test(note))?.[0] ?? null
    return {text, credit: {name, note, ai: !!maker, maker}}
  })
}

export function parseCredits(by = '') {
  return creditParts(by).map(part => part.credit).filter(c => c !== null)
}

export const aiCredits = (credits: ReturnType<typeof parseCredits>) => (credits ?? []).filter(c => c.ai)
