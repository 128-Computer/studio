## Rupture 1.1

Put Rupture after a recorded sound. Open its rack and play the track once to load the waveform. Try **Play the pads** to choose hits by hand or **Flip a drum break** for a sequenced example. Synths pass through unchanged.

### Find the hits

Choose **2–32 slices**. **Attacks** checks energy every five milliseconds, keeps the strongest separated rises and fills the widest remaining gaps. Click **Attacks** to switch to **Grid** for equal divisions. The numbered bank button moves to the next eight pads. Select a pad or turn the wheel to change the next hit.

Drag a vertical marker to place a cut just before the attack. With a marker focused, use Left and Right for one millisecond at a time or hold Shift for ten. A drag writes one undoable edit into the song. Gold markers indicate manual cuts. **Reset**, changing the count or switching modes on the panel clears the manual cuts.

### Copy the rhythm

**Copy Groove** copies a one-cycle Strudel expression for the last sample played. Paste it after a track label in a song that uses Rupture and the same sound pack. It preserves the relative spacing of the cuts. The song tempo sets the length of a cycle. The copy starts with dry slices in source order, so add any effects or gain you want to keep.

In the slice pattern, change the number before an `@` to swap hits. Leave the numbers after `@` alone to keep the timing. For example, changing `2@4500` to `5@4500` puts slice five into the same space.

### Write cuts in code

```js
// @uses rupture@1 iron-bend
beat: s("ibTurn*8").rupture({
  count: 4, marks: [0.18, 0.5, 0.79],
  slice: "1 2 3 2 1 4 3 4", reverse: "0 0 0 [0 1]"
}).gain(.6)
```

Each interior cut is a fraction of the full recording. Supply one fewer cut than slices, in ascending order between zero and one. Missing or invalid maps use automatic divisions. Set `grid: 1` for equal spacing and `marks: 0` to clear manual cuts. A slice number beyond the count plays the last slice.

**Cut** limits playback to the triggering note. **Play** continues past the next boundary. Use `{slice: 1, play: 1, cut: 0}` for the full performance at its original timing. Drag pitch, tone and fade on the display or pattern them in code. Click Forward to reverse playback. Patterned controls follow the code and stay locked until you replace the pattern with a number.

Existing 1.0 calls retain eight attack-based slices and the original positional arguments. New controls follow tone in the order count, grid, marks.
