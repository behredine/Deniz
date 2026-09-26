// Continuous-scroll, immersive PDF reader built on pdf.js. Every page is laid
// out top-to-bottom in one natural-scrolling column; only the pages near the
// viewport are rasterized so long books stay light. A tiny auto-hiding menu
// at the top keeps the reading surface distraction-free.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import { Maximize, Minimize, ZoomIn, ZoomOut } from 'lucide-react'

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

const SCALE_MIN = 0.5
const SCALE_MAX = 3
const PAGE_PAD_X = 24
const PAGE_GAP = 16
const PAD_TOP = 36
const PAD_BOTTOM = 90
const MAX_CANVAS_PX = 40_000_000
const DEFAULT_W = 612
const DEFAULT_H = 792

function clampScale(s: number): number {
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, s))
}

export function PdfView({
  file,
  pageNumber,
  totalPages,
  onSelect,
  onNavigate,
  className,
}: {
  file: string
  pageNumber: number
  totalPages?: number
  onSelect?: (text: string) => void
  onNavigate?: (page: number) => void
  className?: string
}) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const pdfRef = useRef<PDFDocumentProxy | null>(null)
  const onSelectRef = useRef(onSelect)
  const onNavigateRef = useRef(onNavigate)
  onSelectRef.current = onSelect
  onNavigateRef.current = onNavigate

  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scale, setScale] = useState(1)
  const [mode, setMode] = useState<'fit-width' | 'custom'>('fit-width')
  const [total, setTotal] = useState(totalPages ?? 0)
  const [scrollW, setScrollW] = useState(1024)
  const [dims, setDims] = useState<Array<{ w: number; h: number } | null>>([])
  const [range, setRange] = useState<[number, number]>([0, 0])
  const [nearest, setNearest] = useState(1)
  const [showBar, setShowBar] = useState(true)
  const [fullscreen, setFullscreen] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)

  const baseRef = useRef<{ w: number; h: number } | null>(null)
  const readyRef = useRef(false)
  const rangeRef = useRef<[number, number]>([0, 0])
  const nearestRef = useRef(1)
  const actionAnchorRef = useRef<{ page: number; delta: number } | null>(null)
  const captureAnchorRef = useRef<() => { page: number; delta: number } | null>(() => null)
  const hideTimer = useRef<number | null>(null)
  const navTimer = useRef<number | null>(null)
  const lastEmittedPage = useRef(0)
  const firstFrame = useRef(true)
  const restoredRef = useRef(false)
  const glideRef = useRef<{ raf: number } | null>(null)

  const totalN = ready ? total : totalPages ?? 0

  // Load the PDF once per file.
  useEffect(() => {
    let cancelled = false
    setError(null)
    setReady(false)
    setScale(1)
    setMode('fit-width')
    pdfRef.current = null
    baseRef.current = null
    setDims([])
    setTotal(totalPages ?? 0)
    rangeRef.current = [0, 0]
    nearestRef.current = 1
    setNearest(1)
    readyRef.current = false
    firstFrame.current = true
    restoredRef.current = false
    actionAnchorRef.current = null
    cancelGlide()
    void (async () => {
      try {
        await ensureWorker()
        const res = await fetch(file)
        if (!res.ok) throw new Error(`Cannot load file (HTTP ${res.status})`)
        const data = await res.arrayBuffer()
        const pdf = await pdfjsLib.getDocument({ data }).promise
        if (cancelled) return
        pdfRef.current = pdf
        setTotal(pdf.numPages)
        const first = await pdf.getPage(1)
        const v = first.getViewport({ scale: 1 })
        baseRef.current = { w: v.width > 0 ? v.width : DEFAULT_W, h: v.height > 0 ? v.height : DEFAULT_H }
        if (cancelled) return
        setDims(new Array(pdf.numPages).fill(null))
        // Resolve each page's exact dimensions (metadata only) so layout is
        // stable before it is ever scrolled.
        void preloadDims(pdf, cancelled, setDims)
        readyRef.current = true
        setReady(true)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'PDF render failed')
      }
    })()
    return () => {
      cancelled = true
      if (navTimer.current) window.clearTimeout(navTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file, retryNonce])

  // Track container width + layout changes.
  const refreshScrollW = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const w = el.clientWidth
    setScrollW((prev) => (Math.abs(prev - w) > 1 ? w : prev))
  }, [])

  useEffect(() => {
    refreshScrollW()
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const cap = captureAnchorRef.current?.()
      if (cap) actionAnchorRef.current = cap
      refreshScrollW()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [refreshScrollW])

  useEffect(() => {
    const onFs = () => setFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const commonW =
    mode === 'fit-width'
      ? Math.max(scrollW - PAGE_PAD_X * 2, 60)
      : baseRef.current
        ? baseRef.current.w * scale
        : scrollW - PAGE_PAD_X * 2

  const layout = useMemo(() => {
    const n = dims.length || totalN || 1
    const base = baseRef.current ?? { w: DEFAULT_W, h: DEFAULT_H }
    const heights: number[] = []
    const offsets: number[] = []
    let acc = PAD_TOP
    for (let i = 0; i < n; i++) {
      const d = dims[i]
      const w = d?.w || base.w
      const h = d?.h || base.h
      const hh = (commonW * h) / w
      heights.push(hh)
      offsets.push(acc)
      acc += hh + PAGE_GAP
    }
    return { heights, offsets, totalH: acc - PAGE_GAP + PAD_BOTTOM }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims, totalN, commonW])

  // Page under the vertical center of the viewport, per current layout.
  const pageAt = useCallback(
    (st: number) => {
      const vh = scrollRef.current?.clientHeight ?? 0
      const c = st + vh / 2
      for (let i = 0; i < layout.offsets.length; i++) {
        if (layout.offsets[i] + layout.heights[i] / 2 >= c) return i + 1
      }
      return layout.offsets.length
    },
    [layout],
  )

  // Capture the spot currently under the reader's center so a view change can
  // return the reader to the same place. DOM-based so it never goes stale.
  captureAnchorRef.current = () => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0) return null
    const p = Math.max(1, Math.min(layout.offsets.length, nearestRef.current))
    const slot = el.querySelector(`[data-page="${p}"]`)
    if (!slot) return null
    return { page: p, delta: el.scrollTop - (slot as HTMLElement).offsetTop }
  }

  // After a zoom / fit / resize, keep the reader anchored on the same spot.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !readyRef.current) return
    const anchor = actionAnchorRef.current
    actionAnchorRef.current = null
    if (anchor && anchor.page >= 1 && anchor.page <= layout.offsets.length) {
      el.scrollTop = Math.max(0, layout.offsets[anchor.page - 1] + anchor.delta)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, mode, scrollW, ready, layout.totalH])

  // Programmatic navigation. The first real trigger is the mount-time page
// restore and must snap instantly (never animate through the whole book);
// later changes (keyboard/outline jumps) glide smoothly.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !ready) return
    if (firstFrame.current) {
      firstFrame.current = false
      return
    }
    if (nearestRef.current === pageNumber) return
    if (pageNumber >= 1 && pageNumber <= layout.offsets.length) {
      // Ignore feedback from our own scroll→navigate sync: the store's page
      // may echo the page already under the reader's center (e.g. after
      // dimension preloads reshuffle offsets). Gliding then would fight the
      // reader and loop back into scroll→navigate.
      if (pageAt(el.scrollTop) === pageNumber) return
      const top = Math.max(0, layout.offsets[pageNumber - 1] - 12)
      if (!restoredRef.current) {
        restoredRef.current = true
        el.scrollTop = top
      } else {
        glideTo(top)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNumber, ready])

  // Scroll handler: visible range + active page indicator.
  // Report the current page to the parent once scrolling settles. Re-evaluated
  // at fire time so a transient scroll spike (e.g. a jump being clamped while
  // an earlier onScroll fired) can never feed a stale page back into setPage.
  const emitNavRef = useRef<() => void>(() => {})
  emitNavRef.current = () => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0) return
    const p = Math.max(1, Math.min(layout.offsets.length, pageAt(el.scrollTop)))
    if (p === lastEmittedPage.current) return
    lastEmittedPage.current = p
    onNavigateRef.current?.(p)
  }
  const scheduleNav = () => {
    if (navTimer.current) window.clearTimeout(navTimer.current)
    navTimer.current = window.setTimeout(() => emitNavRef.current(), 140)
  }

  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0) return
    const st = el.scrollTop
    const vh = el.clientHeight
    let start = 0
    while (start < layout.offsets.length && layout.offsets[start] + layout.heights[start] < st - vh * 0.4) start++
    let end = start
    while (end < layout.offsets.length && layout.offsets[end] < st + vh * 1.4) end++
    const r: [number, number] = [Math.max(0, start - 2), Math.min(layout.offsets.length, end + 2)]
    if (r[0] !== rangeRef.current[0] || r[1] !== rangeRef.current[1]) {
      rangeRef.current = r
      setRange(r)
    }
    const p = Math.max(1, Math.min(layout.offsets.length, pageAt(st)))
    if (p !== nearestRef.current) {
      nearestRef.current = p
      setNearest(p)
    }
    scheduleNav()
  }, [layout, pageAt])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let raf = 0
    const onScrollEv = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        onScroll()
      })
    }
    el.addEventListener('scroll', onScrollEv, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScrollEv)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [onScroll])

  // Once the document is ready, prime the visible range + indicator.
  useEffect(() => {
    if (!ready) return
    onScroll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready])

  const pct = Math.round((mode === 'fit-width' ? commonW / (baseRef.current?.w || 1) : scale) * 100)

  // rAF-driven glide for programmatic page jumps. Writing scrollTop from JS
// keeps full control: the browser's compositor-driven smooth scroll cannot be
// reliably interrupted when visible pages swap underneath it.
  const cancelGlide = useCallback(() => {
    if (glideRef.current) {
      cancelAnimationFrame(glideRef.current.raf)
      glideRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const glideTo = useCallback((top: number, duration = 380) => {
    const el = scrollRef.current
    if (!el) return
    cancelGlide()
    const from = el.scrollTop
    const diff = top - from
    if (Math.abs(diff) < 2) {
      el.scrollTop = top
      return
    }
    const start = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2
      el.scrollTop = from + diff * ease
      if (t < 1) {
        glideRef.current = { raf: requestAnimationFrame(step) }
      } else {
        glideRef.current = null
      }
    }
    glideRef.current = { raf: requestAnimationFrame(step) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const scrollToPage = useCallback(
    (p: number) => {
      const el = scrollRef.current
      if (!el || layout.offsets.length === 0) return
      const p2 = Math.max(1, Math.min(layout.offsets.length, p))
      glideTo(Math.max(0, layout.offsets[p2 - 1] - 12))
    },
    [layout, glideTo],
  )

  const setFit = useCallback(() => {
    actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
    setMode('fit-width')
  }, [])

  const zoomTo = useCallback((s: number) => {
    actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
    setScale(clampScale(s))
    setMode('custom')
  }, [])

  const zoomBy = useCallback(
    (f: number) => {
      actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
      setScale((cur) => {
        const prev = mode === 'custom' ? cur : commonW / (baseRef.current?.w || 1)
        return clampScale(Math.round(prev * f * 100) / 100)
      })
      setMode('custom')
    },
    [mode, commonW],
  )

  // Selection delegation over any rendered text layer.
  useEffect(() => {
    if (!ready) return
    const onUp = () => {
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      const txt = sel.toString().trim()
      if (txt.length > 2 && sel.anchorNode && scrollRef.current && scrollRef.current.contains(sel.anchorNode)) {
        onSelectRef.current?.(txt.slice(0, 3000))
      }
    }
    document.addEventListener('mouseup', onUp)
    return () => document.removeEventListener('mouseup', onUp)
  }, [ready])

  // Keyboard navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const max = layout.offsets.length || totalN
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
        case ' ':
          scrollToPage(Math.min(nearestRef.current + 1, max))
          e.preventDefault()
          break
        case 'ArrowLeft':
        case 'PageUp':
          scrollToPage(Math.max(nearestRef.current - 1, 1))
          e.preventDefault()
          break
        case 'Home':
          scrollToPage(1)
          e.preventDefault()
          break
        case 'End':
          scrollToPage(max)
          e.preventDefault()
          break
        case '+':
        case '=':
          zoomBy(1.15)
          e.preventDefault()
          break
        case '-':
        case '_':
          zoomBy(1 / 1.15)
          e.preventDefault()
          break
        case '0':
          setFit()
          e.preventDefault()
          break
        case 'f':
        case 'F':
          toggleFullscreen()
          e.preventDefault()
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, totalN, setFit, zoomBy])

  const wakeBar = useCallback(() => {
    setShowBar(true)
    if (hideTimer.current) window.clearTimeout(hideTimer.current)
    hideTimer.current = window.setTimeout(() => setShowBar(false), 2600)
  }, [])

  useEffect(() => {
    if (!ready) return
    const el = scrollRef.current
    if (!el) return
    const onMove = () => wakeBar()
    const onScrollEv = () => wakeBar()
    const onUserScroll = () => cancelGlide()
    el.addEventListener('pointermove', onMove, { passive: true })
    el.addEventListener('scroll', onScrollEv, { passive: true })
    el.addEventListener('wheel', onUserScroll, { passive: true })
    el.addEventListener('touchstart', onUserScroll, { passive: true })
    el.addEventListener('pointerdown', onUserScroll, { passive: true })
    wakeBar()
    return () => {
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('scroll', onScrollEv)
      el.removeEventListener('wheel', onUserScroll)
      el.removeEventListener('touchstart', onUserScroll)
      el.removeEventListener('pointerdown', onUserScroll)
      if (hideTimer.current) window.clearTimeout(hideTimer.current)
    }
  }, [ready, wakeBar, cancelGlide])

  const toggleFullscreen = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen()
    } else {
      void el.requestFullscreen?.()
    }
  }, [])

  const pdf = pdfRef.current
  const zoomMin = pct <= Math.round(SCALE_MIN * 100)
  const zoomMax = pct >= Math.round(SCALE_MAX * 100)

  return (
    <div ref={scrollRef} className={`pdf-scroll relative h-full min-h-0 overflow-auto bg-slate-200/70 dark:bg-slate-950 ${className ?? ''}`} style={{ overflowAnchor: 'none' }}>
      {!ready && !error ? (
        <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-3 text-slate-400">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <span className="text-xs">Loading PDF…</span>
        </div>
      ) : error ? (
        <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="max-w-md text-sm text-rose-500">Could not render this PDF</p>
          <p className="max-w-md break-words text-xs text-slate-400">{error}</p>
          <button
            onClick={() => setRetryNonce((n) => n + 1)}
            className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500"
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div className="relative mx-auto" style={{ width: scrollW, height: layout.totalH }}>
            {layout.offsets.map((top, i) => (
              <PageSlot
                key={i}
                index={i}
                top={top}
                left={Math.max(0, (scrollW - commonW) / 2)}
                width={commonW}
                height={layout.heights[i]}
                active={ready && range[0] <= i && i < range[1]}
                pdf={pdf}
              />
            ))}
          </div>

          {/* Tiny auto-hiding top menu: the only chrome while reading. */}
          <div
            className={`pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center transition-all duration-300 ${showBar ? 'opacity-100' : 'pointer-events-none -translate-y-3 opacity-0'}`}
          >
            <div className="pointer-events-auto mt-1.5 flex select-none items-center gap-1 rounded-full border border-slate-200/80 bg-white/90 py-0.5 pl-2.5 pr-1 text-[11px] text-slate-600 shadow-lg backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-300">
              <span className="font-mono tabular-nums">
                {nearest}/{layout.offsets.length}
              </span>
              <div className="mx-1 h-3 w-px bg-slate-200 dark:bg-slate-700" />
              <button
                onClick={() => zoomBy(1 / 1.15)}
                disabled={zoomMin}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                aria-label="Zoom out"
                title="Zoom out (-)"
              >
                <ZoomOut size={13} />
              </button>
              <span className="w-9 text-center tabular-nums">{pct}%</span>
              <button
                onClick={() => zoomBy(1.15)}
                disabled={zoomMax}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800"
                aria-label="Zoom in"
                title="Zoom in (+)"
              >
                <ZoomIn size={13} />
              </button>
              <button
                onClick={setFit}
                className={`flex h-6 items-center gap-1 rounded-full px-2 hover:bg-slate-100 dark:hover:bg-slate-800 ${mode === 'fit-width' ? 'font-semibold text-indigo-600 dark:text-indigo-400' : ''}`}
                title="Fit to width (0)"
              >
                Width
              </button>
              <button
                onClick={() => zoomTo(1)}
                className={`flex h-6 items-center gap-1 rounded-full px-2 hover:bg-slate-100 dark:hover:bg-slate-800 ${mode === 'custom' && pct === 100 ? 'font-semibold text-indigo-600 dark:text-indigo-400' : ''}`}
                title="Actual size (100%)"
              >
                100%
              </button>
              <div className="mx-1 h-3 w-px bg-slate-200 dark:bg-slate-700" />
              <button
                onClick={toggleFullscreen}
                className="flex h-6 w-6 items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                title="Fullscreen (F)"
                aria-label="Toggle fullscreen"
              >
                {fullscreen ? <Minimize size={13} /> : <Maximize size={13} />}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

// A single laid-out page. The canvas/text-layer nodes stay permanently
// mounted so scroll-range changes never mutate the DOM structure (which would
// interrupt smooth scrolling). Only pages near the viewport are rasterized;
// leaving the viewport releases the canvas buffer.
function PageSlot({
  index,
  top,
  left,
  width,
  height,
  active,
  pdf,
}: {
  index: number
  top: number
  left: number
  width: number
  height: number
  active: boolean
  pdf: PDFDocumentProxy | null
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const wasActiveRef = useRef(false)

  useEffect(() => {
    const was = wasActiveRef.current
    wasActiveRef.current = active
    if (active && pdf) {
      renderPage(index, width, pdf, canvasRef.current, textLayerRef.current)
    } else if (was) {
      const c = canvasRef.current
      const t = textLayerRef.current
      if (c) {
        c.width = 0
        c.height = 0
      }
      if (t) t.innerHTML = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index, width, height, pdf])

  return (
    <div data-page={index + 1} className="absolute" style={{ top, left, width, height }}>
      <div className="relative h-full w-full">
        <canvas ref={canvasRef} className="block bg-white shadow-[0_2px_18px_rgba(15,23,42,0.16)]" />
        <div ref={textLayerRef} className="pdf-text-layer absolute left-0 top-0" />
      </div>
    </div>
  )
}

// Serialized render queue: rasterizing 3+ full pages at once janks the scroll.
const renderQueue: Array<() => Promise<void>> = []
let renderScheduled = false

function enqueue(fn: () => Promise<void>) {
  renderQueue.push(fn)
  if (renderScheduled) return
  renderScheduled = true
  void (async () => {
    while (renderQueue.length) {
      const job = renderQueue.shift()
      if (!job) break
      await job()
    }
    renderScheduled = false
  })()
}

async function renderPage(
  index: number,
  width: number,
  pdf: PDFDocumentProxy,
  canvas: HTMLCanvasElement | null,
  textLayer: HTMLDivElement | null,
) {
  if (!canvas || !textLayer) return
  const w = Math.max(60, Math.floor(width))
  enqueue(async () => {
    let page: pdfjsLib.PDFPageProxy | null = null
    try {
      page = await pdf.getPage(index + 1)
      const v1 = page.getViewport({ scale: 1 })
      const scale = w / (v1.width || 1)
      const viewport = page.getViewport({ scale })
      let outputScale = Math.min(2, window.devicePixelRatio || 1)
      const cssW = Math.floor(viewport.width)
      const cssH = Math.floor(viewport.height)
      if (cssW * cssH * outputScale * outputScale > MAX_CANVAS_PX) {
        outputScale = Math.max(1, Math.sqrt(MAX_CANVAS_PX / (cssW * cssH)))
      }
      canvas.width = Math.floor(cssW * outputScale)
      canvas.height = Math.floor(cssH * outputScale)
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0)
      await page.render({ canvasContext: ctx, viewport } as Parameters<typeof page.render>[0]).promise
      const textContent = await page.getTextContent()
      textLayer.innerHTML = ''
      textLayer.style.width = `${cssW}px`
      textLayer.style.height = `${cssH}px`
      textLayer.style.setProperty('--scale-factor', String(viewport.scale))
      new pdfjsLib.TextLayer({
        textContentSource: textContent,
        container: textLayer,
        viewport,
      } as unknown as ConstructorParameters<typeof pdfjsLib.TextLayer>[0]).render()
    } catch {
      // Page dropped out of view or cancelled mid-render.
    } finally {
      page?.cleanup()
    }
  })
}

async function preloadDims(
  pdf: PDFDocumentProxy,
  cancelled: boolean,
  setDims: (d: Array<{ w: number; h: number } | null>) => void,
) {
  const n = pdf.numPages
  const dims: Array<{ w: number; h: number } | null> = new Array(n).fill(null)
  const CHUNK = 6
  for (let start = 1; start <= n; start += CHUNK) {
    const end = Math.min(n, start + CHUNK - 1)
    const jobs = []
    for (let i = start; i <= end; i++) {
      jobs.push(
        (async () => {
          try {
            const p = await pdf.getPage(i)
            const v = p.getViewport({ scale: 1 })
            dims[i - 1] = { w: v.width > 0 ? v.width : DEFAULT_W, h: v.height > 0 ? v.height : DEFAULT_H }
          } catch {
            // Keep default dimensions for pages that fail metadata read.
          }
        })(),
      )
    }
    await Promise.all(jobs)
    if (cancelled) return
    setDims([...dims])
  }
}