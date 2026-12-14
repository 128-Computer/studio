---
name: strudel-samples
description: Hunt, audition and adapt distinctive recordings or instruments for Strudel songs. Use for sample selection, chops, replacing stock sounds and comparing pack choices in 128.computer.
---

# Find the performance

Use this to find or replace a sound. With MCP, use `search_sounds` for exact calls and pack credits. Audition a short passage with `audio` after approval. For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

Run `await oneTwentyEight.ready()`, then `oneTwentyEight.instruments("electric guitar")`. Keep each result’s exact `key`, `call`, `uses`, credit, licence and URL. General MIDI terms vary by preset. For VCSL prefer the explicit bank. Compare `await oneTwentyEight.preview(key, {note: 50, variant: 0})` WAVs before testing the part in context. Indexes and presets can require network access. In folder mode send `instruments electric guitar` and check `commands.recent`.

Before rendering in 128.computer, use `await oneTwentyEight.samples.analyze()` for unresolved names, variants and slices. For a selected part, `await oneTwentyEight.samples.analyze({tracks:['break'],inspect:true})` can decode up to eight original files. Replace the ID. Approximate attack times and strongest frequencies refer to the first 12 seconds of raw audio. Account for speed, pitch and cuts before aligning it. `oneTwentyEight.math.loop(seconds,bars,targetBpm)` gives source BPM, speed and pitch change in semitones. Confirm the result by ear.

Use [native listening](../strudel-listen/SKILL.md) throughout. Name the musical job before searching. An intimate breath leading into a line, a convincing low hit with a short tail, or a phrase that bends into the tonic are better search criteria than a genre tag alone.

## Try a replacement in 128 Computer

Search `oneTwentyEight.sounds('kick')` in an authorized browser session or look up the exact call and pack ID in https://128.computer/sounds.txt. In the UI use **Sounds**. Copy the listed call verbatim and add `// @uses <pack-id>` with the actual ID to the header for a pack. Reopen the draft to rule out a sound that only worked because another song loaded it first. In a connected local folder, audio in `samples/<name>.wav` with a `samples/<name>.json` sidecar (`"license"` required) plays as `s("<name>")` (note suffixes like `_d5` or `_c4` stay distinct, while numeric variant suffixes like `_01` or `_2` group under `:<n>`); for standalone `.js` files dropped onto 128 Computer from web chat, stick to public packs, built-in synths/banks or Freesound preview URLs so every sound loads anywhere.

For one-shots and textures beyond the packs, search Freesound: `await oneTwentyEight.freesound('vinyl crackle', {duration: '1-5'})`, then `await oneTwentyEight.addFreesound(id)` adds the sample and a credit line to the song. In the UI it's the **Freesound** tab in Sounds. Freesound previews (`https://cdn.freesound.org/previews/…`) also work in community songs.

For a break, mark the second embedded kick before adding a new one. Example: if the slice hits again 0.3125 s later at 192 BPM and normal speed, that's beat two. Try cutting just before the hit or leaving beat two to the slice. Audition both at the target rate. Record the rejected take and the reason to keep the search from starting over.

1. Look through the project’s existing packs, the user's own samples, session takes and curated libraries. Go beyond them when the material is generic. Search for the event that produced the sound, the instrument and era, or the place and performer. Listen inside longer recordings. Include actual playing, rough takes and incidental sounds. Check the decay and the quiet material on either side.
2. Save a shortlist with source and timestamp, audible pitch or noise character, attack delay, useful tail, and purpose.
3. Audition raw, then in the same phrase over unchanged backing at similar perceived level. Include the incumbent. First change only the recording. Then let the strongest take suggest a different groove, harmony or answer. Audition the transition and a late return. Keep the old choice if the new one loses.
4. Preserve natural microtiming. For loop length L seconds spanning B bars at 4/4, source BPM = 240B/L. Straight varispeed factor = target BPM / source BPM. Pitch moves by 12 log₂(factor) semitones. Check the new key. To transpose by n semitones alone, rate = 2^(n/12) and duration divides by rate. Use separate stretching when timing must stay independent. Check transients after processing.
5. For one-shots mark attack, body and tail. Normalize sample positions by full duration for begin/end. Compensate for silence before the attack. Try making a pad from just the tail, or printing a processed reply and using one fragment later. Compare to dry at similar level. Preserve the original performance and stop if another processing pass erases its character.
6. Import as a real editable 128 Computer track and pack. Check a clean reload, seek into the phrase and verify offline export. Save source URLs, transformations and file mapping with the pack. Describe what the sound became in the liner notes.
