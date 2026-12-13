'use client'
// A real link that opens in place: a plain click calls onOpen, while
// ⌘/Ctrl/Shift-click, middle-click and "Open in new tab" use the URL.
export default function NavLink({href, onOpen, current, className, title, children, ...rest}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {onOpen?: () => void, current?: boolean}) {
  const click = e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    onOpen?.()
  }
  return <a href={href} className={className} title={title} aria-current={current ? 'true' : undefined} onClick={click} draggable={false} {...rest}>{children}</a>
}
