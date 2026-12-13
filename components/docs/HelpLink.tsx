'use client'
// A small "?" that opens the guide at one section, in a new tab so the studio
// (and anything playing) stays put.
export default function HelpLink({to, label, className = ''}: {to: string, label: string, className?: string}) {
  return <a className={'helpLink ' + className} href={'/guide#' + to} target="_blank" rel="noopener"
    aria-label={`Help: ${label}`} title={`${label}: open the guide`}>?</a>
}
