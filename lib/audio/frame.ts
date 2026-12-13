'use client'

type Frame = (now: number) => void
const clients = new Set<Frame>()
let pending = 0

function tick(now: number) {
  pending = 0
  for (const draw of clients) {
    try { draw(now) } catch (error) { clients.delete(draw); console.error(error) }
  }
  if (clients.size && !pending) pending = requestAnimationFrame(tick)
}

export function onFrame(draw: Frame) {
  clients.add(draw)
  if (!pending) pending = requestAnimationFrame(tick)
  return () => {
    clients.delete(draw)
    if (!clients.size) { cancelAnimationFrame(pending); pending = 0 }
  }
}
