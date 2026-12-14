// SPDX-License-Identifier: AGPL-3.0-or-later
'use client'
import {stepsOf, setStep} from '../../lib/song/soundEdits'

// One bar of 16 steps for a track whose pattern is a plain step string.
// Toggling a step rewrites the string in the code; the code is the state.
export default function StepRow({text, onChange}) {
  const s = stepsOf(text)
  if (!s) return null
  const count = s.steps.filter(Boolean).length
  return <div className="stepRow" role="group" aria-label={`Steps for ${s.name ?? 'this track'}`}>
    {s.steps.map((on, i) => <button key={i} type="button" aria-pressed={on} aria-label={`Step ${i + 1}`}
      className={i % 4 === 0 ? 'beat' : undefined} disabled={on && count === 1}
      onClick={() => onChange(setStep(text, i, !on))}/>)}
  </div>
}
