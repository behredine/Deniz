// Text page renderer with selectable content.

import { useRef } from 'react'

export function TextView({
  text,
  onSelect,
}: {
  text: string
  onSelect?: (sel: string) => void
  onAsk?: (text: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)

  const handleMouseUp = () => {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed) return
    const t = sel.toString().trim()
    if (t.length > 2) {
      onSelect?.(t.slice(0, 3000))
    }
  }

  return (
    <div className="relative">
      <div
        ref={ref}
        onMouseUp={handleMouseUp}
        className="reader-prose cursor-text select-text whitespace-pre-wrap break-words leading-[1.75] text-slate-700 dark:text-slate-200"
      >
        {text || ' '}
      </div>
      <style>{`
        .reader-prose::selection { background: rgba(14, 165, 233, 0.3); }
      `}</style>
    </div>
  )
}