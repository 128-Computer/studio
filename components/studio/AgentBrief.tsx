'use client'

export default function AgentBrief({value, onChange, newSong = false}: {
  value: string
  onChange: (value: string) => void
  newSong?: boolean
}) {
  return <label className="connectBrief">{newSong ? 'What should your AI make?' : 'What should your AI make or change?'}
    <input value={value} onChange={e => onChange(e.target.value)}
      placeholder={newSong ? 'A broken beat built around a train horn' : 'Keep the drums. Give the piano more space.'}/>
  </label>
}
