import {GuidePage, OnThisPage, Shot, guideMeta} from '../parts'
import GuideShortcuts from '../../../components/docs/GuideShortcuts'
import '../guide.css'

export const metadata = guideMeta('more')

export default async function Page() {
  return <GuidePage slug="more">
    <article className="aboutBody">
      <OnThisPage slug="more"/>

      <h2 id="visuals">Visuals and posters</h2>
      <p>Click <b>Visuals</b> beside Shortcuts or press <kbd>V</kbd> to open a window that follows the music. 128 Computer and its pop-out share one player. Play, pause or seek in either window. Pausing holds the scene. A separately opened Visuals page follows the most recently started song in this browser. Pick a preview or press <kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd>, <kbd>-</kbd> or <kbd>=</kbd>. <b>Auto</b> changes scenes with the song sections.</p>
      <Shot name="stage">Select <b>Dunes</b> and turn on <b>Code</b>. Watch the letters follow the ridge just above the controls.</Shot>
      <p>In the pop-out, press <kbd>L</kbd> or click <b>Code</b> to weave one line of live code into the scene. In Tide, the line reflects in the water. The line rotates between sounding voices. Notes light up as you hear them. For songs such as Iron Bend, you see the call that generated the sound. When no exact position is available, the track label lights instead. Press <kbd>L</kbd> again to hide the code. Drag the bar slider to cue the song. Open <b>Mix</b> to change the palette, motion speed and response to sound. Auto flash enables flashes and strobe bursts. Press <kbd>H</kbd> to hide the controls. Put it on a second screen or a projector, and press <kbd>?</kbd> in it for its controls. The poster button makes a set poster from the song itself, ready to download as a PNG.</p>

      <h2 id="stickers">Stickers</h2>
      <p>Open <b>Stickers</b> and drag them onto 128 Computer. They dance to whatever's playing. Scroll over one to turn it, and drop it on the bin to take it off. The whole set is on the <a href="/stickers">sticker page</a>.</p>

      <h2 id="keys">Keyboard shortcuts</h2>
      <p>Press <kbd>?</kbd> in 128 Computer to see these any time. Single keys work when you're not typing in the code. On Windows and Linux, use Ctrl for ⌘.</p>
      <GuideShortcuts/>

      <h2 id="phones">Phones</h2>
      <p>Playing, mixing, muting and soloing all work by touch. The views move to a tab bar at the bottom. On an iPhone, if you hear nothing, check the silent switch.</p>
      <Shot name="phone">Tap <b>Mix</b> at the bottom. The blue <b>M</b> means Double skin is muted. Tap it again to bring the kick back.</Shot>
    </article>
  </GuidePage>
}
