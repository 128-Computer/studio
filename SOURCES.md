# 128.computer · Recordings and credits

## Strudel instruments

The upstream REPL loads [Uzu drums](https://github.com/tidalcycles/uzu-drumkit), [Uzu wavetables](https://github.com/tidalcycles/uzu-wavetables) and [mridangam](https://github.com/yaxu/mrid) through Strudel’s CDN. These sounds load remotely. Check individual terms before redistributing. Mridangam is performed by Harishankar V Menon and recorded by Arthur Carabott, 2022, under Creative Commons Attribution ShareAlike. The optional [Csound browser engine](https://www.npmjs.com/package/@csound/browser/v/7.0.0) runs in a worker. Review any external orchestra and its terms separately.

The studio uses the preset names and ordering from [@strudel/soundfonts 1.4.0](https://www.npmjs.com/package/@strudel/soundfonts/v/1.4.0). The browser fetches individual [WebAudioFont presets](https://github.com/felixroos/webaudiofontdata) on demand. Check rights for the specific preset before publishing. The Strudel code licence does not establish a common licence for the recordings.

[Versilian Community Sample Library](https://github.com/sgossner/VCSL) publishes its samples under CC0. The studio uses [Strudel’s sample map](https://github.com/felixroos/dough-samples/blob/main/vcsl.json). Both libraries stream from upstream and their recordings stay outside the static export.

## Afterhours

[The demo pack](packs/afterhours/sounds.json) contains 25 sounds. The drums use pitched oscillators, filtered noise and short room responses made from noise. Detuned oscillators form the bowed pads, dub chord and swells. The seven spoken phrases use Kristin Hughes’s public-domain reading of Christina Rossetti’s [Echo for LibriVox](https://librivox.org/echo-by-christina-rossetti/), [take 12](https://archive.org/download/echo_0904_librivox/echo_rossetti_klh.mp3). They were slowed, filtered, saturated and given a short stereo room. Cloud uses overlapping grains of “dreams” through seven tuned resonators.

Afterhours is available at `/packs/afterhours/` and the legacy `/afterhours/` address.

## For Always

Marlo Dianne reads Margery Williams’s [The Velveteen Rabbit for LibriVox](https://librivox.org/the-velveteen-rabbit-by-margery-williams/) (2006). The [For Always pack](packs/for-always/pack.json) uses the dialogue and room sounds at 3:52–6:01 and 24:57–25:08 in the [recording](https://archive.org/download/velveteen_rabbit_librivox/the_velveteen_rabbit_williams.mp3), which is public domain in the US. The edits include filtering, compression and pitch correction on individual syllables. Grains of “long” form the sustained vowel and its reversed swell. The kick, handclap, rim, thud, brush and two hats use synthesized oscillators and filtered noise.

The piano excerpt comes from [Felipe Sarro’s 2009 recording](https://commons.wikimedia.org/wiki/File:Bach-Siloti,_Prelude_in_B_minor_(J._S._Bach,_arranged_Siloti),_arrangement_of_Prelude_in_E_minor_BWV_855a.ogg) of Siloti’s Prelude in B minor, after J. S. Bach’s Prelude in E minor, BWV 855a ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)). The pack contains 0:00.21–0:25.06. The score cuts, reorders, filters and occasionally reverses pieces of that performance.

The drum parts adapt two performances from the [Groove MIDI Dataset](https://magenta.tensorflow.org/datasets/groove), © 2019 Google LLC, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Both are by drummer 1, session 1, takes 126 (funk/fast, 125 BPM) and 101 (dance/disco, 120 BPM). Selected passages are retimed, edited, mapped to Room Takes and layered with synthesized percussion and new fills. See Gillick, Roberts, Engel, Eck and Bamman (2019), [Learning to Groove with Inverse Sequence Transformations](https://proceedings.mlr.press/v97/gillick19a.html), ICML.

The For Always pack is included. The complete local score uses additional recordings and stays outside this distribution.

## Marina (The Birds)

The Marina pack uses two field recordings, both [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The [Marina pack](packs/marina/pack.json) uses the public high-quality MP3 versions supplied by Freesound.

- SoundWithGoza recorded [Gerard singing under a bridge](https://freesound.org/people/SoundWithGoza/sounds/853098/) in Barcelona. He sings *El cant dels ocells*, a [traditional Catalan song documented in 1922](https://musicatradicional.imf.csic.es/ca/piece/36484). The pack filters and levels the stereo take. The score keeps long passages intact and cuts shorter syllables into a second melody. Notes near Gerard’s original pitch play at different speeds. Wider leaps use pitch-synchronous grains. A quieter backing chord comes from his held vowel. The noise at 14.45 seconds and the breaths supply drum attacks and texture.
- Garuda1982 recorded a [wind-up music box playing Brahms’s Lullaby](https://freesound.org/people/Garuda1982/sounds/416384/). The pack uses the winding mechanism, release click and first tine from 0.48 to 3.05 seconds. Repitched pieces of the first strike are layered with synthesized partials to make three playable bells.

The drum kit combines fragments from those recordings with short pitch sweeps and filtered noise. The score synthesizes the bass and plays the Knight upright, concert harp, kicks, snares, brushes and percussion from [Room Takes](#room-takes), also CC0. Glacier stretches the first music-box note into a sustained part, and Fold Synth reshapes the pitched-down strike.

## Good Grace

The Good Grace pack flips Miriam Esther Goldman’s performance of the traditional “I Am a Poor Wayfaring Stranger” on [LibriVox Hymn Collection 001](https://librivox.org/librivox-hymn-collection-vol-001/) (2009), [track 10](https://archive.org/download/hymn_collection_001_0909_librivox/hymns001_iamapoorwayfaringstranger_meg.mp3). The recording is public domain in the United States. The [pack](packs/good-grace/pack.json) filters and levels 0:39–1:14.28. The score cuts, repitches and brakes individual words.

Room Takes supplies the [CC0](https://creativecommons.org/publicdomain/zero/1.0/) upright and percussion detailed below. The pack layers the Knight upright with synthesized tonewheels and mixes acoustic drum attacks with pitched sweeps, filtered noise and short room responses. The bass, horns and record dust use synthesis. The right-hand solo uses individual notes of the same upright. The new harmonies come from the “over Jordan” phrase of Goldman’s recording.

## Iron Bend

The closing percussion hit in [Iron Bend](songs/iron-bend.js), `ibJoint.flac`, layers the joint at 0.173 and 0.176 seconds in `ibSleepers.flac` with a filtered fragment at 4.761 seconds in `ibSteel.flac`. Both are cuts of beneleven’s recording. The three layers play at 0.84×, 0.435× and 0.51× speed with separate decays.

[Iron Bend](songs/iron-bend.js) uses four [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) recordings from Freesound. The [pack](packs/iron-bend/pack.json) uses excerpts of the site's high-quality MP3s.

- beneleven recorded [the elevated N and W trains on a curve in Queens](https://freesound.org/people/beneleven/sounds/114290/). The track joints come from 1.30–9.28 seconds. The score tunes the two pitches in the wheel squeal at 12.07–17.91 seconds down to B-flat and F.
- unfa played [Touching Piano Improvisation](https://freesound.org/people/unfa/sounds/342647/) on an old upright. The pack combines eight cuts from 2.21–14.58 and 33.14–45.85 seconds with a filtered, saturated copy of each. The score retunes and shortens individual notes and lets two longer phrases through.
- Pufermufin recorded [LOVELY CHINESE GUZHENG BOWED.wav](https://freesound.org/people/Pufermufin/sounds/396903/). The glissando, bow and taps come from 0.09–3.94, 5.25–11.50 and 22.55–24.66 seconds. The first attack of the glissando becomes the plucked melody in the second verse.
- HenKonen's [Drum break 3.wav](https://freesound.org/people/HenKonen/sounds/682218/) supplies the hits and four little fills. The pack filters, pitches and saturates the cuts and layers a synthesized pitch sweep into the kick. The bass uses synthesized partials and a brief filtered noise attack.

## Birdstrike

[Birdstrike · 196 BPM](packs/birdstrike-196/pack.json) uses nine original synthesizer sounds and six new synthesized parts. Five drum loops use pitched oscillators, filtered noise and short reflections. A bank of oscillators with moving formants makes the vowel. [Individual credits](packs/birdstrike-196/sounds.json) identify each part. The development session can use a separate local pack with [jungle breaks](https://www.musicradar.com/music-tech/sampleradar-207-free-90s-jungle-samples) and a [wordless ad-lib](https://www.musicradar.com/news/tech/free-vocal-ad-lib-samples). That pack is excluded from the public catalog.

The [Birdstrike pack](packs/birdstrike/pack.json) cuts six phrases from Diana Tudor's recording of a [Common Blackbird song (Turdus merula)](https://commons.wikimedia.org/wiki/File:Common_Blackbird_song_(Turdus_merula).ogg), 30 March 2022, licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The excerpts are filtered, faded, slowed, reversed and retuned. This is the separate Canopy pack.

## Tension Wire

[The Tension Wire pack](packs/tension-wire/pack.json): Rekkerd Analog Kick Pack by Ronnie at Rekkerd.org, edited and filtered, CC BY 3.0. See sources for all credits.

- Rekkerd Analog Kick Pack, Ronnie at Rekkerd.org. Jomox MBase 01: <https://rekkerd.org/rekkerd-analog-kick-pack-65-free-kick-drum-samples/>
- Future Music / MusicRadar, drum breaks on a Ludwig Super Classic: <https://www.musicradar.com/news/tech/sampleradar-200-free-drum-break-samples-522667>
- MusicRadar, World Percussion: <https://www.musicradar.com/news/sampleradar-free-world-percussion-samples>
- MusicRadar, Roland SH-101: <https://www.musicradar.com/news/tech/sampleradar-123-free-roland-sh-101-synth-samples-529084>
- Future Music / MusicRadar, Dub Percussion: <https://www.musicradar.com/news/sampleradar-253-free-dub-percussion-samples>
- Versilian Community Sample Library: <https://github.com/sgossner/VCSL>
- Cori Samuel reads A Dream Within a Dream by Edgar Allan Poe, LibriVox take 03: <https://www.gutenberg.org/files/28908/28908_index.html>
- felix.blume, Post vibrating, contact microphone: <https://freesound.org/people/felix.blume/sounds/169798/>
- LilMati, Abandoned Metro Tunnel 05: <https://freesound.org/people/LilMati/sounds/396544/>
- JavierZumer, Contact Microphone on Metallic Drying Rack Impacts: <https://freesound.org/people/JavierZumer/sounds/418452/>
- CHallSmith, Metal Distress, Barbed Wire in Windstorm: <https://freesound.org/people/CHallSmith/sounds/870790/>
- delfieldrecordings, London Underground last Train, Bethnal Green Area, UK: <https://freesound.org/people/delfieldrecordings/sounds/842067/>

## Second reading

[The Second reading pack](packs/second-reading/pack.json): Echo by Christina Rossetti, read by David Barnes and JemmaBlythe for LibriVox. Sung vowels and lines from Computer Music / MusicRadar SampleRadar, performer uncredited. Edited, band-limited and level matched. Sung lines tuned to F minor.

- <https://librivox.org/echo-by-christina-rossetti/>
- <https://www.musicradar.com/news/tech/free-female-vocal-samples>

## Bow Room

[The Bow Room pack](packs/bow-room/pack.json): VS Chamber Orchestra 2 Community Edition, Versilian Studios. Recorded by Sam Gossner & Simon Dalzell, editing by Elan Hickler / Soundemote. CC0 1.0.

- <https://github.com/sgossner/VSCO-2-CE>

## Played percussion

[The Played percussion pack](packs/live-hands/pack.json): MusicRadar SampleRadar, 204 Percussion Samples, 301 Percussion Loops, 477 Ultimate Hi-Hat Samples.

- <https://www.musicradar.com/news/tech/sampleradar-204-free-percussion-samples-523942>
- <https://www.musicradar.com/news/sampleradar-ultimate-hi-hat-samples-1>
- <https://www.musicradar.com/news/sampleradar-percussion-loops-samples-1>

## Night Circuit

[The Night Circuit pack](packs/night-circuit/pack.json): Dmitriy “Cyberworm” Vasilyev, Rhythm Lab.

- Access Virus B: <https://rhythm-lab.com/access-virus-b-reese-and-bass-pack/>
- Access Virus: <https://rhythm-lab.com/pads-textures-sampled-from-access-virus/>
- Korg Wavestation SR: <https://rhythm-lab.com/korg-wavestation-sr-samples/>
- Novation Supernova: <https://rhythm-lab.com/supernova-various-synth-sounds/>
- Vintage pads and textures: <https://rhythm-lab.com/vintage_pads_textures/>

## Silver Halide

[The Silver Halide pack](packs/silver-halide/pack.json): AirChime K5LA by HarveyHenkelmann and vintage diesel by Craig Smith / USC Cinema, CC0. Guitar and voice from MusicRadar SampleRadar. Edited and processed for 128.computer.

- <https://www.musicradar.com/news/sampleradar-free-processed-guitar-samples>
- <https://www.musicradar.com/news/tech/free-vocal-ad-lib-samples>
- <https://commons.wikimedia.org/wiki/File:AirChime_K5LA.ogg>
- <https://freesound.org/people/craigsmith/sounds/438779/>

## Studio bank

[The Studio bank pack](packs/studio-bank/pack.json): Lexicon 480L Large Hall impulse response from the Hopkins IR Library by Greg Hopkins, Hopkins Media Services (2012). CC BY.

## Room Takes

The [57 edits](packs/room-takes/sounds.json) use [CC0](https://creativecommons.org/publicdomain/zero/1.0/) recordings. [Audizer](https://audizer.com/free-drum-kits/acoustic/) supplied the drum mixes from Karoryfer Samples’ [Gogodze Phu Vol II](https://shop.karoryfer.com/pages/free-gogodze-phu-vol-ii) and [Swirly Drums](https://shop.karoryfer.com/pages/free-swirly-drums), and Versilian Studios’ [Virtuosity Drums](https://versilian-studios.com/virtuosity-drums/) with Austin McMahon. The Knight upright, concert harp, marimba and bowed vibraphone come from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL).

The edits trim silence, roll off rumble, narrow the stereo field, match levels across takes and fade the tails. Both kicks layer a centered drum attack over a short synthesized sine with a falling pitch. The [sample map](packs/room-takes/strudel.json) lists variants in playback order and assigns the pitched instruments their sounding notes.

## Echo Readers

[Echo Readers](packs/echo-readers/pack.json) contains 14 spoken excerpts from three LibriVox readings of Christina Rossetti’s [Echo](https://librivox.org/echo-by-christina-rossetti/). The recordings are identified as public domain in the US in the source banks. [The sample list](packs/echo-readers/sounds.json) gives the reader, original recording, start time in seconds and duration for each excerpt. The clips were cut, levelled and converted to FLAC.

- [Kristin Hughes](https://archive.org/download/echo_0904_librivox/echo_rossetti_klh.mp3)
- [David Barnes](https://archive.org/download/echo_0904_librivox/echo_rossetti_drb.mp3)
- [JemmaBlythe](https://archive.org/download/echo_0904_librivox/echo_rossetti_jb.mp3)

## Interface

[Solar icons](https://www.figma.com/community/file/1166831539721848736) by 480 Design, via the [Iconify Solar collection](https://github.com/iconify/icon-sets/blob/master/json/solar.json), are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The app uses a subset with shorter keys and adjusts icon size and color.

The web interface takes cues from the [GarageBand tracks area](https://support.apple.com/guide/garageband/tracks-area-gbndd5d532f6/mac), [Logic Pro](https://www.apple.com/logic-pro/) and [macOS Tahoe](https://www.apple.com/newsroom/2025/06/macos-tahoe-26-makes-the-mac-more-capable-productive-and-intelligent-than-ever/). The CSS tokens use system color and typography measurements from macOS.
