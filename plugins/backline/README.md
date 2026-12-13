# Backline

Backline runs one stereo amp per track. A palm mute and a ringing chord share the same power supply response and room tail. Each channel has its own speaker response and reflection times. The speaker, valves and needle respond to the louder of the two output peaks. Click the valves to bypass or restore the amp.

## Dial in the amp

Start with **Mix** fully clockwise. Set the level going into the amp with the track’s gain. Move **Drive** until the chord starts to break up. Use **Level** to match the bypassed loudness. Double-click a knob to reset it.

- **Tight** trims lows before distortion. Turn it up if low notes blur together.
- **Sag** lets a hard attack pull down the gain for a moment. Keep it low for fast downstrokes.
- Drag the microphone right to move **Mic** from the darker edge to the brighter centre of the cone.
- Drag up to raise **Room** and bring up early reflections. For a close sound under a vocal, keep this low.
- **Mix** blends the dry track with the amp. At zero the dry signal passes through unchanged.

## Automation

Use a pattern for a repeating change. This riff moves the mic on alternate bars.

```js
// @uses backline
riff: note("d2 ~ f2 eb2").s("sawtooth").gain(.16).backline({drive:.47, mic:"<.23 .78>"})
```

For a scored performance, add an `ampRide` object to the event value. Its numeric fields are offsets from the knob positions. For example, `{ampRide:{tight:.15, room:-.1}}` tightens a muted note and moves it closer. The amp clamps each result to 0–1 and smooths the change over a few milliseconds. Knobs without a pattern stay editable.
