// Byte Me: crush (bit depth) and coarse (sample-and-hold), then a band
// squeeze that narrows toward a phone speaker as squash goes up.
export default function setup({chain}) {
  chain('lofi', (v, {bits, rate, squash}) => {
    const out = {...v}
    if (bits < 16) out.crush = bits
    if (rate > 1) out.coarse = rate
    if (squash > .01) {
      out.cutoff = Math.min(v.cutoff ?? 20000, Math.round(16000 * (1 - squash) ** 2.4 + 900))
      out.hcutoff = Math.max(v.hcutoff ?? 0, Math.round(20 + squash ** 1.5 * 700))
    }
    return out
  })
}
