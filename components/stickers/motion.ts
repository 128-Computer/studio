import {ROT, SQ, SC, TX, TY, spring, play, lean, flash} from '../motion/animate'

const blink = [{scale: '1 1'}, {scale: '1 .08', offset: .4}, {scale: '1 1'}]

// Hold contact long enough to read even when a roll lands every other frame.
const strokePose = (angle: number) => [
  {...ROT(angle), offset: .2}, {...ROT(angle * .94), offset: .46},
  {...ROT(-angle * .12), offset: .86}, {...ROT(0), offset: 1},
]
const strokes = {
  left: [strokePose(50), strokePose(62)],
  right: [strokePose(-50), strokePose(-62)],
  hat: strokePose(27),
}

// (p: parts, k: kind, a: count, beat or position, b: playing)
export const REACT = {
  drummer: (p, k, n, d, event) => {
    const hit = d ?? k
    const stroke = event?.value.drumRoll
    if (Number.isInteger(stroke)) {
      // Alternate hands, leaving time to lift before the next stroke on that side.
      const left = stroke % 2 === 0, accent = stroke % 3 === 0
      const ms = Math.max(60, Math.min(160, event.duration * 2000))
      const swing = hit === 'hat' ? strokes.hat : strokes[left ? 'left' : 'right'][Number(accent)]
      play(left ? p.armL : p.armR, swing, ms, 0, 20)
      if (hit === 'hat') play(p.cymbal, spring(ROT, 9, 2, 5), 210)
      if (accent) {
        play(p.root, spring(ROT, left ? -8 : 8, 1, 4, .15), ms * 1.6)
        play(p.head, spring(SQ, .16, 1, 5, .15), ms * 1.5)
      }
      return
    }
    if (hit === 'kick') { play(p.root, spring(TY, 3.5, 1.3, 6, .08), 300); play(p.head, spring(SQ, .08, 1.8, 6, .08), 300) }
    else if (hit === 'snare' || hit === 'clap') play(p.armL, spring(ROT, 40, 1.1, 6, .14), 340)
    else if (hit === 'rim') play(p.armL, spring(ROT, 24, 1.2, 7, .14), 260)
    else if (hit === 'hat' || hit === 'open' || hit === 'ride' || hit === 'crash') {
      play(p.armR, spring(ROT, hit === 'crash' ? 30 : 25, 1.1, 7, .2), hit === 'crash' ? 360 : 230)
      const big = {hat: [5, 450], open: [9, 800], ride: [6, 700], crash: [16, 1200]}[hit]
      play(p.cymbal, spring(ROT, big[0], 2.2, 4.5, .08), big[1], 30, 40)
      if (hit === 'crash') play(p.cymbal, spring(SC, .12, 1.5, 5, .08), 700, 30)
    }
    else if (hit === 'perc') play(n % 2 ? p.armL : p.armR, spring(ROT, n % 2 ? 20 : -20, 1.2, 7, .14), 240)
  },
  cymbal: (p, k, n, d) => {
    const hit = d ?? (k === 'hat' ? 'hat' : null)
    const big = {hat: [5, 480], open: [10, 900], ride: [7, 800], crash: [18, 1400]}[hit]
    if (!big) return
    play(p.cymbal, spring(ROT, n % 2 ? big[0] : -big[0], 2, 4, .06), big[1], 0, 40)
    if (hit === 'crash') { play(p.cymbal, spring(SC, .1, 1.4, 5, .06), 800); flash(p.shimmer, 700) }
    else if (hit === 'open') flash(p.shimmer, 400)
    if (n % 2 === 0 || hit !== 'hat') play(p.tss, spring(SC, .16, 1.5, 6), 300)
  },
  kick: (p, k, n, d) => {
    if ((d ?? k) !== 'kick') return
    play(p.drum, spring(SQ, .06, 1.6, 6, .06), 320)
    play(p.head, spring(SC, .07, 2, 6, .06), 260)
    play(p.pedal, spring(TY, 2.5, 1.4, 7, .06), 240)
  },
  snare: (p, k, n, d) => {
    const hit = d ?? k
    if (hit === 'snare' || hit === 'clap') { play(p.drum, spring(SQ, .05, 1.8, 6, .06), 300); play(p.sticks, spring(TY, -7, 1.3, 5, .08), 420) }
    else if (hit === 'rim') play(p.sticks, spring(ROT, n % 2 ? 6 : -6, 1.6, 6), 300)
  },
  computer: (p, k, a) => {
    if (k === 'kick') play(p.root, spring(TY, -5, 1.4, 6), 360)
    else if (k === 'vox') play(p.mouth, [{scale: '1 1'}, {scale: '1.06 2.1', offset: .2}, {scale: '1 1.7', offset: .6}, {scale: '1 1'}], 380)
    else if (k === 'beat' && a % 8 === 7) play(p.eyes, blink, 180)
    else if (k === 'lead' && a % 3 === 0) play(p.eyes, [{translate: '0 0'}, {translate: '4px 0', offset: .2}, {translate: '4px 0', offset: .7}, {translate: '0 0'}], 600)
  },
  vinyl: (p, k, a, playing) => {
    if (k === 'frame') { if (playing) for (const el of p.spin) el.style.rotate = (a * 360 % 360).toFixed(1) + 'deg' }
    else if (k === 'bass') play(p.label, spring(SC, .07, 1.5, 6), 260)
  },
  braces: (p, k, n) => {
    if (k === 'snare') { play(p.braceL, spring(TX, 6, 1.8, 5), 440); play(p.braceR, spring(TX, -6, 1.8, 5), 440) }
    else if (k === 'hat') play(p.note, spring(ROT, n % 2 ? 12 : -12, 1, 5), 300)
    else if (k === 'kick') play(p.note, spring(TY, -5, 1.5, 6), 320)
  },
  speaker: (p, k) => {
    if (k === 'kick') { play(p.woofer, spring(SC, .2, 2.2, 6, .06), 300); play(p.waves, spring(TX, 4, 1.4, 6), 360) }
    else if (k === 'bass') play(p.woofer, spring(SC, .07, 2, 7, .06), 200)
    else if (k === 'hat') play(p.tweeter, spring(SC, .16, 2, 7, .06), 160)
  },
  badge: (p, k, a) => {
    if (k === 'beat') play(p.root, spring(ROT, a % 2 ? 7 : -7, 1.2, 5, .12), 460)
    else if (k === 'other') p.burst.forEach(el => el.animate([{rotate: '0deg'}, {rotate: '200deg', offset: .7}, {rotate: '180deg'}], {duration: 900, easing: 'cubic-bezier(.2, .7, .3, 1)'}))
  },
  headphones: (p, k, a) => {
    if (k === 'bass') { play(p.cupL, spring(TX, 3.5, 1.6, 6), 300); play(p.cupR, spring(TX, -3.5, 1.6, 6), 300) }
    else if (k === 'beat' && a % 2 === 0) lean(p.root, a % 4 ? 6 : -6, 700)
  },
  drop: (p, k) => {
    if (k === 'snare') play(p.root, [{translate: '0 0'}, {translate: '-4px 1px', offset: .15}, {translate: '3px -1px', offset: .35}, {translate: '-2px 0', offset: .6}, {translate: '1px 0', offset: .8}, {translate: '0 0'}], 260)
    else if (k === 'lead') { flash(p.zap, 220); play(p.zap, spring(SC, .25, 1.5, 6), 260) }
    else if (k === 'kick') play(p.bolt, spring(SQ, .05, 2, 6), 260)
  },
  cassette: (p, k, a, playing) => {
    if (k === 'frame') { if (playing) { const d = a * 540; for (const el of p.reelL) el.style.rotate = (d % 360).toFixed(1) + 'deg'; for (const el of p.reelR) el.style.rotate = (d * .8 % 360).toFixed(1) + 'deg' } }
    else if (k === 'hat') play(p.root, spring(ROT, a % 2 ? 2.5 : -2.5, 1.5, 6), 260)
  },
  sun: (p, k, a) => {
    if (k === 'beat') for (const el of p.rays) { const d = a * 15; el.style.rotate = d + 'deg'; el.animate([{rotate: d - 15 + 'deg'}, {rotate: d + 4 + 'deg', offset: .35}, {rotate: d - 1 + 'deg', offset: .7}, {rotate: d + 'deg'}], {duration: 380, easing: 'ease-out'}) }
    else if (k === 'snare') play(p.sweat, [{translate: '0 0', opacity: 1}, {translate: '0 7px', opacity: .2, offset: .55}, {translate: '0 -3px', opacity: 0, offset: .6}, {translate: '0 0', opacity: 1}], 420)
    else if (k === 'kick') play(p.face, spring(SQ, -.07, 1.6, 6), 300)
  },
  lighter: (p, k, a) => {
    if (k === 'beat' && a % 2 === 0) lean(p.hand, a % 4 ? 7 : -7, 820)
    else if (k === 'vox') play(p.flame, [{scale: '1 1'}, {scale: '1.15 1.45', offset: .15}, {scale: '.95 1.2', offset: .45}, {scale: '1.05 1.3', offset: .7}, {scale: '1 1'}], 620)
    else if (k === 'lead') play(p.flame, spring(ROT, a % 2 ? 9 : -9, 2, 5), 300)
    else if (k === 'hat') flash(p.sparks, 200)
  },
  fader: (p, k) => {
    const meter = h => [{translate: '0 0'}, {translate: `0 ${h}px`, offset: .08}, {translate: `0 ${h * .3}px`, offset: .55}, {translate: '0 0'}]
    if (k === 'kick') play(p.capA, meter(-24), 420)
    else if (k === 'bass') play(p.capB, meter(12), 300)
    else if (k === 'hat') play(p.knob, spring(ROT, 35, 1.2, 5), 380)
    else if (k === 'snare') flash(p.led, 240)
  },
  cat: (p, k, n) => {
    if (k === 'hat') play(n % 2 ? p.earL : p.earR, spring(ROT, n % 2 ? -14 : 14, 2, 6), 220)
    else if (k === 'snare') play(p.head, spring(TY, 3.5, 1.4, 6), 320)
    else if (k === 'vox') play(p.eyes, [{scale: '1 1'}, {scale: '1 .1', offset: .2}, {scale: '1 .1', offset: .8}, {scale: '1 1'}], 520)
    else if (k === 'lead' && n % 4 === 0) play(p.eyes, [{translate: '0 0'}, {translate: '-3px 0', offset: .15}, {translate: '-3px 0', offset: .75}, {translate: '0 0'}], 700)
  },
  heart: (p, k) => {
    if (k === 'kick') play(p.heart, [{scale: 1}, {scale: 1.11, offset: .12}, {scale: .99, offset: .32}, {scale: 1.05, offset: .46}, {scale: 1}], 460)
    else if (k === 'bass') play(p.cone, spring(SC, .13, 2, 7, .06), 220)
  },
  shades: (p, k, a) => {
    if (k === 'beat' && a % 2 === 1) play(p.brows, spring(TY, -6, 1.2, 5), 420)
    else if (k === 'snare') play(p.glint, [{scale: .5, rotate: '0deg'}, {scale: 1.35, rotate: '45deg', offset: .3}, {scale: 1, rotate: '90deg'}], 360)
    else if (k === 'lead') play(p.shades, spring(TY, -2.5, 1.6, 6), 300)
    else if (k === 'vox') play(p.mouth, spring(SQ, .12, 1.4, 5), 400)
  },
  play: (p, k) => {
    if (k === 'kick') play(p.cap, [{translate: '0 0', scale: '1 1'}, {translate: '0 7px', scale: '1.02 .97', offset: .12}, {translate: '0 -1.5px', scale: '1 1', offset: .5}, {translate: '0 .5px', offset: .75}, {translate: '0 0'}], 340)
  },
  moon: (p, k, n) => {
    if (k === 'hat') { const s = p['star' + n % 3]; play(s, [{scale: .4, rotate: '0deg'}, {scale: 1.3, rotate: '30deg', offset: .3}, {scale: 1, rotate: '0deg'}], 360) }
    else if (k === 'vox') play(p.zz, [{translate: '0 0', opacity: 1}, {translate: '4px -8px', opacity: 0, offset: .6}, {translate: '0 4px', opacity: 0, offset: .61}, {translate: '0 0', opacity: 1}], 900)
    else if (k === 'lead' && n % 2 === 0) play(p.moon, spring(ROT, -8, 1, 4), 600)
  },
  glowstick: (p, k, a) => {
    if (k === 'beat') lean(p.stick, a % 2 ? 14 : -14, 420)
    else if (k === 'lead') play(p.glow, [{scale: 1, opacity: 1}, {scale: 1.12, opacity: .55, offset: .2}, {scale: 1, opacity: 1}], 300)
    else if (k === 'hat') play(p.sparkle, spring(SC, .18, 1.5, 6), 240)
  },
  worm: (p, k) => {
    if (k === 'bass') p.seg.forEach((el, i) => el.animate(spring(TY, -7, 1.3, 5), {duration: 380, delay: (i % 7) * 32, easing: 'linear'}))
    else if (k === 'kick') play(p.head, spring(ROT, 9, 1.4, 5), 360)
    else if (k === 'vox') play(p.head, spring(SC, .14, 1.6, 6), 360)
  },
  floppy: (p, k, a) => {
    if (k === 'snare') play(p.shutter, [{translate: '0 0'}, {translate: '11px 0', offset: .18}, {translate: '11px 0', offset: .45}, {translate: '-1.5px 0', offset: .8}, {translate: '0 0'}], 420)
    else if (k === 'beat' && a % 4 === 0) play(p.root, spring(ROT, 4, 1.3, 5), 480)
  },
  duck: (p, k) => {
    if (k === 'kick') play(p.head, spring(ROT, 9, 1.2, 6, .12), 380)
    else if (k === 'snare' || k === 'other') play(p.wing, [{rotate: '0deg'}, {rotate: '-18deg', offset: .25}, {rotate: '10deg', offset: .55}, {rotate: '-6deg', offset: .8}, {rotate: '0deg'}], 300)
  },
}
