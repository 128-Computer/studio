import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import '../guide.css'

export const metadata = guideMeta('studio')

export default async function Page() {
  return <GuidePage slug="studio">
    <article className="aboutBody">
      <OnThisPage slug="studio"/>

      <h2 id="studio">Around 128 Computer</h2>
      <p>The toolbar has play, stop and loop, then the position: bar, time, section and tempo. Drag any of those up or down to move through the song or change the tempo, and double-click to reset. A thin line under the code shows how far through the song you are, and you can drag it too.</p>
      <ul>
        <li><b>Visual</b> (<kbd>⌘1</kbd>) is the arrangement. Each track is a row with its waveform. Section names run along the top: click one to jump there. Open a row to edit that track's code in place.</li>
        <li><b>Volume automation</b> (<kbd>A</kbd> in Visual) shows programmed gain. A yellow line follows the song’s volume points. Dots show sampled event gains when there’s no explicit curve. Hover for bar and dB, or click a track’s yellow icon to expand its lane. Focus the expanded graph and use the arrow keys to inspect points. The graph is read-only. Mixer faders apply a separate adjustment.</li>
        <li><b>Mix</b> (<kbd>⌘2</kbd>) is a mixer: a fader, pan, reverb and delay for every track, plus mute and solo.</li>
        <li><b>Code</b> (<kbd>⌘3</kbd>) is the whole song. <kbd>⌘4</kbd> opens a terminal under it: type <code>help</code> for commands like <code>seek 65</code> or <code>solo kick</code>.</li>
      </ul>
      <p><kbd>←</kbd> <kbd>→</kbd> move one bar, <kbd>⇧←</kbd> <kbd>⇧→</kbd> jump between sections, and <kbd>L</kbd> loops the section you're in.</p>

      <p>To check the score before playback, open the terminal with <kbd>⌘4</kbd> and type <code>analyze</code>. For a closer look, try <code>analyze 1 8</code> or add two track IDs, as in <code>analyze 1 8 kick bass</code>. The report highlights nearby attacks, overlapping notes and repeated rhythms. Listen before deciding which ones to change.</p>

      <h2 id="edit">Edit the kick</h2>
      <p>For a quick balance change, move the first fader in <b>Mix</b>. To change the part itself, go back to <b>Visual</b> and click the arrow beside <b>Double skin</b>. Its code opens right under the waveform.</p>
      <Shot name="code">Drag <code>1.103</code> down to <code>.9</code> in the kick code. Leave the filter at <code>26</code> to hear just the level change.</Shot>
      <p>In the editor, drag a number up or down to change it. Drag a note like <code>g4</code> to change its pitch, or drag a chord like <code>[c4,eb4,g4]</code> to move all three notes together. <a href="/s/demo?lesson=1">Try it in a guided song</a>.</p>
      <p>Listen again with the bass playing. Can you still follow the kick? Put the number back to compare. For an edit across several tracks, <a href="/guide/agent">ask your agent</a> to work from this version.</p>
      <Shot name="mix">In <b>Mix</b>, tap <b>S</b> on Double skin to hear the kick alone. Tap the yellow <b>S</b> again to hear it with the bass.</Shot>
      <p>To change the whole song, open <b>Mix → Master → FX</b>. Try Gentle glue, choose a busy bar, then press <b>Measure A/B</b> and <b>Play matched</b>. Switch between the original and the draft. Listen for the kick losing its punch. <b>Apply to song</b> writes the draft to the code. The volume adjustment used for comparison stays out of exports.</p>
      <Shot name="mastering">The draft measured 0.4 dB louder over bars 7–10. <b>Play matched</b> turns it down by that much for the comparison.</Shot>
      <h3>Keep or undo a change</h3>
      <ul>
        <li><b>Drag numbers, notes and chords</b> in the code. You hear the change as you drag.</li>
        <li><b>Type anything</b>, then press <kbd>⌘↵</kbd> (Ctrl+Enter). The song picks up your change without stopping.</li>
        <li><b>Mute and solo</b>: select a track and press <kbd>M</kbd> or <kbd>S</kbd>. <kbd>⇧M</kbd> clears them.</li>
        <li>Choose <b>Remix</b> on a library song to open your own copy with the current mix and credits. If you’ve already edited it, use <b>More → Remix</b>. The copy goes into your connected folder or <b>Your songs</b> in this browser. Double-click its title to rename it. The link below opens the original.</li>
        <li><b>Revert</b> goes back to the saved version. <kbd>⌘S</kbd> saves your own songs in this browser, and downloads the <code>.js</code> file for library songs.</li>
      </ul>

      <h2 id="effects">Effects and plugins</h2>
      <p>A plugin can play your notes as an instrument or change a track’s audio with an effect. Choose <b>Plugins</b> in the toolbar to open the sidebar. Drag a plugin onto a track, or select the track and press <b>+</b>. 128 Computer adds the plugin to the track’s code. Your agent can make the same edit. <a href="/plugins">Browse plugins and try examples →</a></p>
      <ul>
        <li><b>Built into Strudel</b>: fades, filters, reverb, echo, sidechain, distortion, swing and more. Each one adds a line of plain Strudel code, so the song still plays anywhere Strudel runs. Start here.</li>
        <li><b>Plugins</b> include effects like time stretch and wavefolding. In <b>Visual</b> and <b>Mix</b>, click the plug beside a track name to open its rack. Hover to see the plugins in order. A number means several plugins are attached. The plug dims when all are switched off.</li>
      </ul>

      <Shot name="plugins">Select Double skin, search for <b>Big Room</b> and choose <b>Add to Double skin</b>. Bypass it in the rack and listen for the reverb tail between hits.</Shot>

      <h2 id="sounds">Find a sound</h2>
      <p>Open <b>Sounds</b> in the toolbar and search for <b>kick</b>. Use the play triangle to compare two recordings. Listen for the length of the low note after the click. <a href="/sounds">Listen to the public sound packs →</a></p>
      <Shot name="sounds">Narrow the search to <b>kick room</b>. Select <b>step</b> from Room Takes, then try <b>Preview</b>. Choose <b>Add track</b> to hear it in the song.</Shot>
      <h3>Use your own recordings</h3>
      <p>Drop audio files (WAV, MP3, OGG, FLAC, AIFF or M4A) anywhere on the page. <code>clap.wav</code> then plays with <code>s("clap")</code>. Files that differ only by a number become variants (<code>kick1.wav</code>, <code>kick2.wav</code> are <code>s("kick:0")</code>, <code>s("kick:1")</code>), and a dropped folder becomes a pack. Drag any sound from <b>Sounds</b> in the toolbar onto your code to use it.</p>
      <p className="note">Your sounds stay in this browser (up to 50 MB a file and 500 MB in all). Anyone else playing your song hears silence where they'd be.</p>
    </article>
  </GuidePage>
}
