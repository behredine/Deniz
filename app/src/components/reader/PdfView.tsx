// PDF renderer using pdf.js. Renders the current page to canvas.
// Text is selectable via an overlay (rendered twice using text layer).

import { useEffect, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'

let workerPromise: Promise<void> | null = null

function ensureWorker(): Promise<void> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker.default
    })()
  }
  return workerPromise
}

export function PdfView({
  file,
  pageNumber,
  onSelect,
  className,
}: {
  file: string
  pageNumber: number
  onSelect?: (text: string) => void
  className?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)
  const scale = 1.4

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        await ensureWorker()
        const res = await fetch(file)
        const data = await res.arrayBuffer()
        const pdf = await pdfjsLib.getDocument({ data }).promise
        const page = await pdf.getPage(clampPage(pageNumber, pdf.numPages))
        const viewport = page.getViewport({ scale })

        const canvas = canvasRef.current
        const textLayer = textLayerRef.current
        if (!canvas || !textLayer || cancelled) return

        canvas.width = viewport.width
        canvas.height = viewport.height
        canvas.style.width = `${viewport.width}px`
        canvas.style.height = `${viewport.height}px`
        textLayer.style.width = `${viewport.width}px`
        textLayer.style.height = `${viewport.height}px`

        const ctx = canvas.getContext('2d')
        if (!ctx) return
        const renderTask = page.render({ canvasContext: ctx, viewport, canvas })
        await renderTask.promise

        // Build the text layer for selection.
        const textContent = await page.getTextContent()
        textLayer.innerHTML = ''
        const tl = await import('pdfjs-dist')
        await (tl.TextLayer as unknown as {
          render: (p: Record<string, unknown>) => Promise<{ cancel: () => void }>
        }).render({
          textContentSource: textContent,
          container: textLayer,
          viewport,
        })


        // Hook selection.
        textLayer.addEventListener('mouseup', () => {
          const sel = window.getSelection()
          if (sel && sel.toString().trim().length > 2) {
            onSelect?.(sel.toString().slice(0, 3000))
          }
        })
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'PDF render failed')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [file, pageNumber, onSelect])

  if (error) {
    return <div className="p-6 text-sm text-rose-500">Could not render this PDF: {error}</div>
  }

  return (
    <div ref={containerRef} className={`relative overflow-auto ${className ?? ''}`}>
      <div className="relative mx-auto shadow-lg" style={{ width: 'fit-content' }}>
        <canvas ref={canvasRef} className="block bg-white" />
        <div ref={textLayerRef} className="pdf-text-layer absolute left-0 top-0" />
      </div>
    </div>
  )
}

function clampPage(p: number, max: number): number {
  return Math.min(max, Math.max(1, p))
}