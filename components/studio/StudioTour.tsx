'use client'
import {useLayoutEffect, useRef, useState} from 'react'
import {Dialog, Modal, ModalOverlay, OverlayArrow} from 'react-aria-components'
import {Button, Popover} from '../ui'
import {Sticker} from '../stickers/Stickers'
import {useNarrow} from '../../lib/useNarrow'
import AgentSetup from './AgentSetup'
import styles from './StudioTour.module.css'

const steps = [
  {at: '.trackRow.selected .trackHead', sticker: 'fader', title: 'Edit in the studio',
    body: 'Use Mix for quick level changes and solos. In Visual, the arrow beside each track opens its code. Let’s open one.'},
  {at: '.trackRow[data-tour-track] ~ .inlineCode .inlineMain > :first-child', sticker: 'braces', title: 'Get more control in code',
    body: 'For precise timing and evolving patterns, edit the track here. Drag a number to change it, or switch to Code for the full song.'},
  {at: '.soundsPanel[aria-label="Sounds"] .soundsPanelHead', sticker: 'headphones', title: 'Find a sound',
    body: 'Search by instrument. Press Play to preview a sound. The plus adds it as a new track.'},
  {at: '.pluginsPanel .soundsPanelHead', sticker: 'cassette', title: 'Shape it with plugins',
    body: 'Try a demo to hear what a plugin does. Add effects to the selected track in the order you want to hear them.'},
  {at: '.connectButton', sticker: 'computer', title: 'Best with your AI',
    body: 'Your agent can write the parts, try sounds and revise the mix together. Give it a reference and one change to make. You decide what stays.'},
]
type Props = {onLesson: () => void, song: boolean, hasTracks: boolean, step: number, setStep: (s: number) => void, start: () => void}

export default function StudioTour({onLesson, song, hasTracks, step, setStep, start}: Props) {
  const item = steps[step - 1]
  const home = song ? '.connectButton' : '.tourStart'
  const anchor = item?.at ?? home
  const close = () => setStep(-1)
  return <Tip key={step + anchor} anchor={anchor} home={home} step={step} close={close}>
    {step === 0 ? <>
      <Film/>
      <h2>Start with a sound you love</h2>
      <p>Give your AI a reference track and tell it what you like. It can write the music while you listen and edit here.</p>
      <Button className={styles.cta} variant="primary" onPress={() => setStep(6)}>Set up my agent</Button>
      <Button className={styles.cta} onPress={onLesson}>Try a guided song</Button>
      <footer>
        <Button variant="quiet" onPress={close}>Skip</Button>
        <Button variant="quiet" href="/guide" target="_blank" rel="noopener">Guide</Button>
        <Button variant="quiet" onPress={start}>{song && !hasTracks ? 'Tour a demo song' : 'Take the tour'} →</Button>
      </footer>
    </> : step === 6 ? <Setup close={close} back={() => setStep(0)}/> : <>
      <header>
        <Sticker name={item.sticker} size={56} tilt={-7}/>
        <div><span>Studio tour · {step} of {steps.length}</span><h2>{item.title}</h2></div>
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

function Film() {
  const player = useRef<HTMLVideoElement>(null)
  const [started, setStarted] = useState(false)
  const [failed, setFailed] = useState(false)
  return <div className={styles.film}>
    <video ref={player} className={styles.video} poster="/studio-tour.jpg" playsInline preload="none"
      controls={started} onPlay={() => setStarted(true)} onEnded={() => setStarted(false)}
      aria-label="Studio walkthrough with instrumental music and on-screen instructions">
      <source src="/studio-tour.mp4" type="video/mp4"/>
    </video>
    {!started && <button type="button" className={styles.watch} onClick={() => {
      if (failed) { window.open('/studio-tour.mp4', '_blank', 'noopener'); return }
      player.current?.play().catch(() => setFailed(true))
    }}><span>{failed ? 'Open video' : '▶  Watch guide · 0:38'}</span></button>}
  </div>
}

function Setup({close, back}: {close: () => void, back: () => void}) {
  const narrow = useNarrow()
  return <>
    <header><Sticker name="computer" size={56} tilt={-6}/><h2>Where does your AI work?</h2></header>
    <AgentSetup initialMode={narrow || !('showDirectoryPicker' in window) ? 'chat' : 'folder'} buttonClass={styles.cta}/>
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
    <Modal className={styles.centered + ' ' + styles.large}>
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
      aria-label={step === 0 ? 'Welcome to 128.computer' : step === 6 ? 'Set up my agent' : 'Studio tour, step ' + step + ' of ' + steps.length}>
      {children}
    </Dialog>
  </Popover>
}
