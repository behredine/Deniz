import { useCallback, useEffect, useState } from 'react'
import { WaterWaveMark } from '../ui/WaterWaveMark'
import { Sparkles } from 'lucide-react'

interface FloatingPos {
  x: number
  y: number
  text: string
  placeBelow: boolean
}

export function AskDenizFloatingButton({
  containerRef,
  onAsk,
}: {
  containerRef?: React.RefObject<HTMLElement | null>
  onAsk: (text: string) => void
}) {
  const [pos, setPos] = useState<FloatingPos | null>(null)

  const checkSelection = useCallback(() => {
    // Delay slightly so the browser finishes updating selection on mouseup / touch
    window.setTimeout(() => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed || !sel.rangeCount) {
        setPos(null)
        return
      }

      const text = sel.toString().trim()
      if (text.length < 2) {
        setPos(null)
        return
      }

      const anchor = sel.anchorNode
      const focus = sel.focusNode
      const anchorEl = anchor instanceof HTMLElement ? anchor : anchor?.parentElement
      const focusEl = focus instanceof HTMLElement ? focus : focus?.parentElement

      // Ignore selections inside side panels, dialogs, inputs, textareas, or navigation
      if (
        anchorEl?.closest('aside, [role="dialog"], input, textarea, button, nav') ||
        focusEl?.closest('aside, [role="dialog"], input, textarea, button, nav')
      ) {
        setPos(null)
        return
      }

      // If containerRef is supplied, ensure selection is within it
      if (containerRef?.current && anchorEl && !containerRef.current.contains(anchorEl)) {
        setPos(null)
        return
      }

      try {
        const range = sel.getRangeAt(0)
        const rect = range.getBoundingClientRect()
        if (rect.width === 0 && rect.height === 0) {
          setPos(null)
          return
        }

        const btnWidth = 126
        const btnHeight = 36
        const placeBelow = rect.top < 64
        const y = placeBelow ? rect.bottom + 8 : rect.top - btnHeight - 8
        const x = Math.max(
          12,
          Math.min(window.innerWidth - btnWidth - 12, rect.left + rect.width / 2 - btnWidth / 2),
        )

        setPos({
          x,
          y,
          text: text.slice(0, 3000),
          placeBelow,
        })
      } catch {
        setPos(null)
      }
    }, 15)
  }, [containerRef])

  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('#ask-deniz-floating-btn')) return
      setPos(null)
    }

    const handleScroll = () => {
      // Re-evaluate or dismiss on scroll
      checkSelection()
    }

    document.addEventListener('mouseup', checkSelection)
    document.addEventListener('keyup', checkSelection)
    document.addEventListener('mousedown', handleDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', checkSelection)

    return () => {
      document.removeEventListener('mouseup', checkSelection)
      document.removeEventListener('keyup', checkSelection)
      document.removeEventListener('mousedown', handleDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', checkSelection)
    }
  }, [checkSelection])

  if (!pos) return null

  return (
    <div
      id="ask-deniz-floating-btn"
      className="fixed z-50 pointer-events-auto select-none transition-all duration-100 ease-out"
      style={{
        left: `${pos.x}px`,
        top: `${pos.y}px`,
      }}
      onMouseDown={(e) => {
        // Prevent default so clicking this button doesn't clear the browser text selection
        e.preventDefault()
        e.stopPropagation()
      }}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault()
          e.stopPropagation()
          const textToAsk = pos.text
          setPos(null)
          onAsk(textToAsk)
        }}
        className="group flex items-center gap-1.5 rounded-full bg-slate-900 px-3.5 py-1.5 text-[12px] font-medium text-white shadow-xl shadow-slate-950/25 ring-1 ring-white/20 transition-all hover:bg-slate-800 hover:scale-[1.04] active:scale-[0.96] dark:bg-slate-800 dark:text-teal-200 dark:border dark:border-teal-700/60 dark:shadow-black/50 cursor-pointer animate-in fade-in zoom-in-95 duration-150"
        title="Ask Deniz about this selection"
        aria-label="Ask Deniz about this selection"
      >
        <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-teal-500/20 text-teal-300 group-hover:scale-110 transition-transform">
          <WaterWaveMark size={12} />
        </div>
        <span className="font-semibold tracking-tight text-white dark:text-slate-100">Ask Deniz</span>
        <Sparkles size={11} className="text-teal-400 group-hover:rotate-12 transition-transform" />
      </button>
    </div>
  )
}
