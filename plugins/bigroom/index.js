// Big Room: Strudel's reverb (room, roomsize) and its tempo-synced feedback
// delay (delay, delaysync, delayfeedback), set together.
export default function setup({chain}) {
  chain('bigroom', (v, {space, size, echo, time, feedback}) => {
    const out = {...v}
    if (space > 0) { out.room = space; out.roomsize = .6 + size * 9.4 }
    if (echo > 0 && feedback > 0) { out.delay = echo; out.delaysync = time; out.delayfeedback = feedback }
    return out
  })
}
