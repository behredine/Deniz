// Text page renderer with selectable content and Ask-AI affordance.

import { useRef, useState } from 'react'
import { Button } from '../ui/button'

export function TextView({
  text,
  onSelect,
  onAsk,
}: {
  text: string
  onSelect: (sel: string) => void
  onAsk?: (text: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [selection, setSelection] = useState<string | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  const handleMouseUp = () => {
    const sel = window.getSelection()
    if (!sel) return
    const t = sel.toString().trim()
    if (t.length > 2) {
      setSelection(t.slice(0, 3000))
      const range = sel.getRangeAt(0)
      const rect = range.getBoundingClientRect()
      setPos({ x: rect.left, y: rect.top - 44 })
    } else {
      setSelection(null)
      setPos(null)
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
      {selection && pos && (
        <div
          className="absolute z-30"
          style={{ left: pos.x, top: Math.max(8, pos.y) }}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-800">
            <Button
              size="sm"
              onClick={() => {
                onSelect(selection)
                onAsk?.(selection)
                setSelection(null)
                setPos(null)
              }}
            >
              Ask AI
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                onSelect(selection)
                setSelection(null)
                setPos(null)
              }}
            >
              Copy
            </Button>
          </div>
        </div>
      )}
      <style>{`
        .reader-prose::selection { background: rgba(99, 102, 241, 0.25); }
      `}</style>
    </div>
  )
}