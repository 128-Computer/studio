'use client'
import {useLayoutEffect, useRef, useState} from 'react'
import {Dialog, Modal, ModalOverlay, OverlayArrow} from 'react-aria-components'
import {Button, Popover} from '../ui'
import {Sticker} from '../stickers/Stickers'
import ProviderMark from '../brand/ProviderMark'
import {useFolder} from '../../lib/storage/folder'
import AgentSetup from './AgentSetup'
import styles from './StudioTour.module.css'

const steps = [
  {at: '.trackRow.selected .trackHead', sticker: 'fader', title: 'Edit in 128 Computer',
    body: <>Every track is written in Strudel code. In Visual, click the arrow beside a track to see what’s playing. <a href="https://strudel.cc/workshop/first-sounds/" target="_blank" rel="noopener noreferrer">Strudel docs ↗</a></>},
  {at: '.trackRow[data-tour-track] ~ .inlineCode .inlineMain > :first-child', sticker: 'braces', title: 'Get more control in code',
    body: 'Drag a number, note or chord up or down. Switch to Code to see the whole song in one file, ready for your agent to edit.'},
  {at: '.soundsPanel[aria-label="Sounds"] .soundsPanelHead', sticker: 'headphones', title: 'Find a sound',
    body: 'Preview an instrument here. Press + to add a track and 128 Computer writes the code for you.'},
  {at: '.pluginsPanel .soundsPanelHead', sticker: 'cassette', title: 'Shape it with plugins',
    body: 'Drag a plugin from this sidebar onto a track. An instrument plays the notes. An effect like Big Room adds echoes to the audio. Both appear in the code.'},
  {at: '.connectButton', sticker: 'computer', title: 'Best with your AI',
    body: 'Ask your agent to edit the song file. Try “Keep the drums and give the chorus a warmer bass line.” Listen, then tell it what to change.'},
]
type Props = {onLesson: () => void, song: boolean, hasTracks: boolean, step: number, setStep: (s: number) => void, start: () => void, newSong: () => void, pauseStudio: () => void}

export default function StudioTour({onLesson, song, hasTracks, step, setStep, start, newSong, pauseStudio}: Props) {
  const folder = useFolder()
  const item = steps[step - 1]
  const home = song ? '.connectButton' : '.tourStart'
  const anchor = item?.at ?? home
  const close = () => setStep(-1)
  return <Tip key={step + anchor} anchor={anchor} home={home} step={step} close={close}>
    {step === 0 ? <>
      <Film pauseStudio={pauseStudio}/>
      <h2>Work in the same folder</h2>
      <p>Your whole song is code. {folder.supported
        ? 'Open your song folder in 128 Computer and in Codex or Claude Code. Ask for a beat. 128 Computer reloads the file each time your agent saves.'
        : 'Use desktop Chrome or Edge to share a music folder with your agent. You can also try a guided song right here.'}</p>
      <div className={styles.actions}>
        <Button variant="primary" onPress={folder.supported ? newSong : onLesson}>{folder.supported ? 'New song' : 'Try a guided song'}</Button>
        <Button onPress={() => setStep(6)}>Set up my agent</Button>
        {folder.supported && <Button onPress={onLesson}>Try a guided song</Button>}
      </div>
      <footer>
        <Button variant="quiet" onPress={close}>Skip</Button>
        <Button variant="quiet" href="/guide" target="_blank" rel="noopener">Guide</Button>
        <Button variant="quiet" onPress={start}>{song && !hasTracks ? 'Tour a demo song' : 'Take the tour'} →</Button>
      </footer>
    </> : step === 6 ? <Setup newSong={newSong} close={close} back={() => setStep(0)}/> : <>
      <header>
        <Sticker name={item.sticker} size={56} tilt={-7}/>
        <div><span className={styles.stepCount}>Tour · {step} of {steps.length}</span><h2>{item.title}</h2></div>
      </header>
      <p>{item.body}</p>
      <footer>
        <Button variant="quiet" onPress={close}>{step === steps.length ? 'Done' : 'Skip tour'}</Button>
        <Button variant="quiet" onPress={() => setStep(step - 1)}>Back</Button>
        <Button variant="primary" onPress={() => setStep(step + 1)}>{step === steps.length ? 'Set up my agent' : 'Next'}</Button>
      </footer>
    </>}
  </Tip>
}

function Film({pauseStudio}: {pauseStudio: () => void}) {
  const player = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'ready' | 'watching' | 'ended' | 'failed'>('ready')
  const fail = () => setState('failed')
  const watch = (from: number) => {
    const video = player.current
    if (!video) return
    if (state === 'failed') { window.open('/studio-tour.mp4', '_blank', 'noopener'); return }
    video.currentTime = from
    video.play().catch(e => { if (e.name !== 'AbortError') fail() })
  }
  return <>
    <div className={styles.film}>
    <video ref={player} className={styles.video} poster="/studio-tour.jpg" playsInline preload="none"
      controls={state === 'watching'} onPlay={() => { pauseStudio(); setState('watching') }}
      onEnded={() => setState('ended')}
      onError={fail}
      aria-label="Make Night Bus with a local folder and a coding agent. Hear the bass come in at bar three.">
      <source src="/studio-tour.mp4" type="video/mp4" onError={fail}/>
      <track kind="captions" src="/studio-tour.vtt" srcLang="en" label="English"/>
    </video>
    {state !== 'watching' && <button type="button" className={styles.watch} onClick={() => watch(0)}>
      <span>{state === 'failed' ? 'Open video' : state === 'ended' ? '▶  Replay' : '▶  Watch · 0:44'}</span>
    </button>}
    </div>
    {state === 'watching' && <div className={styles.chapters} role="group" aria-label="Video chapters">
      <Button variant="quiet" onPress={() => watch(0)}>Folder</Button>
      <Button variant="quiet" onPress={() => watch(13.5)}>Song</Button>
      <Button variant="quiet" onPress={() => watch(20.5)}>Prompt</Button>
      <Button variant="quiet" onPress={() => watch(31)}>Listen</Button>
    </div>}
  </>
}

function Setup({close, back, newSong}: {newSong: () => void, close: () => void, back: () => void}) {
  const folder = useFolder()
  return <>
    <header>
      <Sticker name="computer" size={64} tilt={-6}/>
      <div>
        <h2>Where does your AI work?</h2>
        <div className={styles.suggestion}>
          <ProviderMark maker="OpenAI"/>
          <span>Try <strong>GPT-6.3</strong> for your first song.</span>
        </div>
      </div>
    </header>
    <AgentSetup buttonClass={styles.cta} folderAction={folder.supported ? <>
      <p>{folder.status === 'open'
        ? <>Create a song in <b>{folder.name}</b>. Open this folder in Codex or Claude Code and ask it to edit the song file.</>
        : <>Choose <b>New song → Open a folder</b>. Use a dedicated music folder and open it in Codex or Claude Code too. Your agent edits the file and 128 Computer reloads it.</>}</p>
      <Button variant="primary" className={styles.cta} onPress={newSong}>New song</Button>
    </> : <p>For live file edits, open 128.computer in desktop Chrome or Edge. Choose <b>New song → Open a folder</b> and open the same folder in your agent. For a text-only assistant, choose Chat app.</p>}/>
    <footer><Button variant="quiet" onPress={back}>Back</Button><Button onPress={close}>Done</Button></footer>
  </>
}

function Tip({anchor, home, step, close, children}: {
  anchor: string, home: string, step: number, close: () => void, children: React.ReactNode
}) {
  const trigger = useRef<HTMLElement>(null)
  const [ready, setReady] = useState(false)
  const [above, setAbove] = useState(false)
  const panel = step === 3 || step === 4
  const large = step === 0 || step === 6
  useLayoutEffect(() => {
    // Docks load on demand. Wait for the real panel before attaching the tip.
    const position = () => {
      if (panel && trigger.current) setAbove(trigger.current.getBoundingClientRect().left < 380)
    }
    const locate = (selector: string) => {
      const el = document.querySelector<HTMLElement>(selector)
      if (!el) return false
      trigger.current = el
      if (!large) el.classList.add(styles.target)
      el.scrollIntoView({block: 'nearest', inline: 'nearest'})
      position()
      setReady(true)
      return true
    }
    window.addEventListener('resize', position)
    const observer = new MutationObserver(() => { if (locate(anchor)) observer.disconnect() })
    if (!locate(anchor)) observer.observe(document.body, {childList: true, subtree: true})
    const timer = setTimeout(() => {
      if (!trigger.current) { observer.disconnect(); locate(home) }
    }, 2000)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('resize', position)
      observer.disconnect()
      trigger.current?.classList.remove(styles.target)
    }
  }, [anchor, home, large, panel])
  if (!ready) return null
  if (large) return <ModalOverlay isOpen isDismissable onOpenChange={open => { if (!open) close() }} className={styles.overlay}>
    <Modal className={styles.centered + ' ' + styles.large + (step === 0 ? ' ' + styles.welcome : '')}>
      <Dialog data-studio-tour="" className={styles.dialog} aria-label={step === 0 ? 'Welcome to 128.computer' : 'Set up my agent'}>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
  const placement = panel ? above ? 'top' : 'left top' : 'bottom'
  return <Popover triggerRef={trigger} isOpen onOpenChange={open => { if (!open) close() }}
    className={styles.pop + (large ? ' ' + styles.large : '')} placement={placement} offset={12}>
    <OverlayArrow className={styles.arrow}>
      <svg width="18" height="9" viewBox="0 0 18 9"><path d="M0 9 9 0 18 9"/></svg>
    </OverlayArrow>
    <Dialog data-studio-tour="" className={styles.dialog}
      aria-label={step === 0 ? 'Welcome to 128.computer' : step === 6 ? 'Set up my agent' : 'Tour, step ' + step + ' of ' + steps.length}>
      {children}
    </Dialog>
  </Popover>
}
