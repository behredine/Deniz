// Continuous-scroll, immersive PDF reader built on pdf.js. Every page is laid
// out top-to-bottom in one natural-scrolling column; only the pages near the
// viewport are rasterized so long books stay light. A tiny auto-hiding menu
// at the top keeps the reading surface distraction-free.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import {
  ChevronLeft, ChevronRight, Maximize, Minimize, RotateCw,
  Search, X, ZoomIn, ZoomOut,
} from 'lucide-react'
import { useReader } from '../../stores/useReader'
import { setWindowFullscreen } from '../../lib/platform'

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
const PAD_TOP = 20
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
  const [visualScale, setVisualScale] = useState<number | null>(null)
  const [mode, setMode] = useState<'fit-width' | 'fit-page' | 'custom'>('fit-width')
  const [total, setTotal] = useState(totalPages ?? 0)
  const [scrollW, setScrollW] = useState(1024)
  const [scrollH, setScrollH] = useState(768)
  const [dims, setDims] = useState<Array<{ w: number; h: number } | null>>([])
  const [range, setRange] = useState<[number, number]>([0, 0])
  const [nearest, setNearest] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchStatus, setSearchStatus] = useState('')
  const [pageInput, setPageInput] = useState('1')
  const [toolbarHost, setToolbarHost] = useState<HTMLElement | null>(null)
  const pageInputFocusedRef = useRef(false)

  useEffect(() => {
    setToolbarHost(document.getElementById('study-reader-tools'))
  }, [])

  const baseRef = useRef<{ w: number; h: number } | null>(null)
  const readyRef = useRef(false)
  const rangeRef = useRef<[number, number]>([0, 0])
  const nearestRef = useRef(1)
  const actionAnchorRef = useRef<{ page: number; ratio: number } | null>(null)
  const captureAnchorRef = useRef<() => { page: number; ratio: number } | null>(() => null)
  const navTimer = useRef<number | null>(null)
  const lastEmittedPage = useRef(0)
  const firstFrame = useRef(true)
  const restoredRef = useRef(false)
  const glideRef = useRef<{ raf: number } | null>(null)
  const zoomByRef = useRef<(factor: number) => void>(() => {})
  const pinchPointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchStartRef = useRef<{ distance: number; scale: number } | null>(null)
  const zoomGestureAnchorRef = useRef<{ page: number; ratio: number } | null>(null)
  const zoomGestureOriginRef = useRef<number | null>(null)
  const zoomGestureTimerRef = useRef<number | null>(null)
  const gestureScaleRef = useRef<number | null>(null)
  const scaleRef = useRef(scale)
  const modeRef = useRef(mode)
  const commonWRef = useRef(0)

  const totalN = ready ? total : totalPages ?? 0

  // Load the PDF once per file.
  useEffect(() => {
    let cancelled = false
    setError(null)
    setReady(false)
    setScale(1)
    setVisualScale(null)
    setMode('fit-width')
    setRotation(0)
    setSearchQuery('')
    setSearchStatus('')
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
    zoomGestureAnchorRef.current = null
    zoomGestureOriginRef.current = null
    gestureScaleRef.current = null
    if (zoomGestureTimerRef.current) window.clearTimeout(zoomGestureTimerRef.current)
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
    const h = el.clientHeight
    setScrollW((prev) => (Math.abs(prev - w) > 1 ? w : prev))
    setScrollH((prev) => (Math.abs(prev - h) > 1 ? h : prev))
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
      : mode === 'fit-page'
        ? Math.max(Math.min(scrollW - PAGE_PAD_X * 2, (scrollH - PAD_TOP - PAD_BOTTOM) * (baseRef.current?.w || DEFAULT_W) / (baseRef.current?.h || DEFAULT_H)), 60)
      : baseRef.current
        ? (rotation % 180 === 0 ? baseRef.current.w : baseRef.current.h) * scale
        : scrollW - PAGE_PAD_X * 2
  scaleRef.current = scale
  modeRef.current = mode
  commonWRef.current = commonW

  const layout = useMemo(() => {
    const n = dims.length || totalN || 1
    const base = baseRef.current ?? { w: DEFAULT_W, h: DEFAULT_H }
    const heights: number[] = []
    const offsets: number[] = []
    let acc = PAD_TOP
    for (let i = 0; i < n; i++) {
      const d = dims[i]
      const w = rotation % 180 === 0 ? d?.w || base.w : d?.h || base.h
      const h = rotation % 180 === 0 ? d?.h || base.h : d?.w || base.w
      const hh = (commonW * h) / w
      heights.push(hh)
      offsets.push(acc)
      acc += hh + PAGE_GAP
    }
    return { heights, offsets, totalH: acc - PAGE_GAP + PAD_BOTTOM }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dims, totalN, commonW, rotation])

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
    const pageEl = slot as HTMLElement
    const pageHeight = Math.max(1, pageEl.offsetHeight)
    return {
      page: p,
      ratio: (el.scrollTop - pageEl.offsetTop) / pageHeight,
    }
  }

  // After a zoom / fit / resize, keep the reader anchored on the same spot.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !readyRef.current) return
    const anchor = actionAnchorRef.current
    actionAnchorRef.current = null
    if (anchor && anchor.page >= 1 && anchor.page <= layout.offsets.length) {
      el.scrollTop = Math.max(0, layout.offsets[anchor.page - 1] + layout.heights[anchor.page - 1] * anchor.ratio)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, mode, scrollW, scrollH, rotation, ready, layout.totalH])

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

  // Leave ordinary wheel/touchpad scrolling to the browser compositor. Only
  // intercept the platform pinch gesture, which browsers expose as Ctrl+wheel.
  const onWheel = useCallback(
    (event: WheelEvent) => {
      const el = scrollRef.current
      if (!el || !el.contains(event.target as Node)) return
      if (event.ctrlKey || event.metaKey || event.deltaZ !== 0) {
        event.preventDefault()
        event.stopPropagation()
        const wheelEvent = event as WheelEvent & { wheelDeltaY?: number; wheelDeltaX?: number }
        const delta = event.deltaY || -(wheelEvent.wheelDeltaY ?? 0) || event.deltaX || -(wheelEvent.wheelDeltaX ?? 0)
        if (delta) zoomByRef.current(Math.pow(1.5, -delta / 40))
      }
    },
    [],
  )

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

  const setFitPage = useCallback(() => {
    actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
    setMode('fit-page')
  }, [])

  const rotatePage = useCallback(() => {
    actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
    setRotation((value) => (value + 90) % 360)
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

  const currentDocumentScale = mode === 'custom' ? scale : commonW / (baseRef.current?.w || 1)
  const commitGestureZoom = useCallback(() => {
    const next = gestureScaleRef.current
    if (next === null) return
    const el = scrollRef.current
    const origin = zoomGestureOriginRef.current
    const factor = visualScale !== null && currentDocumentScale > 0 ? visualScale / currentDocumentScale : 1
    if (el && origin !== null && factor > 0 && layout.offsets.length > 0) {
      // Convert the current viewport top through the temporary transform. The
      // resulting page point is the exact frame the user saw at release.
      const visualTop = origin + (el.scrollTop - origin) / factor
      let page = layout.offsets.length - 1
      for (let i = 0; i < layout.offsets.length; i++) {
        if (visualTop < layout.offsets[i] + layout.heights[i]) {
          page = i
          break
        }
      }
      const ratio = (visualTop - layout.offsets[page]) / Math.max(1, layout.heights[page])
      actionAnchorRef.current = { page: page + 1, ratio }
    } else {
      actionAnchorRef.current = zoomGestureAnchorRef.current
    }
    gestureScaleRef.current = null
    zoomGestureAnchorRef.current = null
    zoomGestureOriginRef.current = null
    zoomGestureTimerRef.current = null
    setVisualScale(null)
    setScale(next)
    setMode('custom')
  }, [currentDocumentScale, layout, visualScale])

  const applyGestureZoom = useCallback(
    (nextScale: number) => {
      if (gestureScaleRef.current === null) {
        gestureScaleRef.current = currentDocumentScale
        zoomGestureAnchorRef.current = captureAnchorRef.current?.() ?? null
        const el = scrollRef.current
        zoomGestureOriginRef.current = el ? el.scrollTop + el.clientHeight / 2 : null
      }
      gestureScaleRef.current = clampScale(nextScale)
      setVisualScale(gestureScaleRef.current)
      if (zoomGestureTimerRef.current) window.clearTimeout(zoomGestureTimerRef.current)
      zoomGestureTimerRef.current = window.setTimeout(commitGestureZoom, 180)
    },
    [currentDocumentScale, commitGestureZoom],
  )

  zoomByRef.current = (factor) => applyGestureZoom((gestureScaleRef.current ?? currentDocumentScale) * factor)

  // Some Windows precision touchpads expose pinch as pointer input instead
  // of Ctrl+wheel. Keep the two-finger gesture scoped to the PDF viewport.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !ready) return
    const pointers = pinchPointersRef.current
    const distance = () => {
      const values = [...pointers.values()]
      if (values.length < 2) return 0
      return Math.hypot(values[0].x - values[1].x, values[0].y - values[1].y)
    }
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 2) {
        actionAnchorRef.current = captureAnchorRef.current?.() ?? actionAnchorRef.current
        pinchStartRef.current = {
          distance: distance(),
          scale: modeRef.current === 'custom' ? scaleRef.current : commonWRef.current / (baseRef.current?.w || 1),
        }
      }
    }
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== 'touch' || !pointers.has(event.pointerId)) return
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      const start = pinchStartRef.current
      if (!start || pointers.size !== 2) return
      const current = distance()
      if (current <= 0 || start.distance <= 0) return
      event.preventDefault()
      applyGestureZoom(start.scale * (current / start.distance))
    }
    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId)
      if (pointers.size < 2) pinchStartRef.current = null
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointermove', onMove, { passive: false })
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointercancel', onUp)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointercancel', onUp)
      pointers.clear()
      pinchStartRef.current = null
    }
  }, [ready, applyGestureZoom])

  const searchDocument = useCallback(async () => {
    const query = searchQuery.trim().toLowerCase()
    const pdf = pdfRef.current
    if (!query || !pdf) return
    setSearchStatus('Searching…')
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const content = await page.getTextContent()
      const text = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .toLowerCase()
      page.cleanup()
      if (text.includes(query)) {
        setSearchStatus(`Page ${i} of ${pdf.numPages}`)
        scrollToPage(i)
        return
      }
    }
    setSearchStatus('No matches')
  }, [searchQuery, scrollToPage])

  useEffect(() => {
    if (!pageInputFocusedRef.current) setPageInput(String(nearest))
  }, [nearest])

  const commitPageInput = useCallback(() => {
    const value = Number.parseInt(pageInput, 10)
    const max = layout.offsets.length
    if (!Number.isFinite(value) || max === 0) {
      setPageInput(String(nearest))
      return
    }
    const page = Math.max(1, Math.min(max, value))
    setPageInput(String(page))
    scrollToPage(page)
  }, [layout.offsets.length, nearest, pageInput, scrollToPage])

  // Selection delegation over any rendered text layer.
  useEffect(() => {
    if (!ready) return
    const el = scrollRef.current
    if (!el) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('.pdf-text-layer, button, input, textarea, [role="dialog"]')) return
      window.getSelection()?.removeAllRanges()
    }
    const onUp = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target && target.closest('button, aside, [role="dialog"], input, textarea, nav')) return
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      const txt = sel.toString().trim()
      if (txt.length > 2 && sel.anchorNode && scrollRef.current && scrollRef.current.contains(sel.anchorNode)) {
        onSelectRef.current?.(txt.slice(0, 3000))
      }
    }
    el.addEventListener('mousedown', onDown)
    document.addEventListener('mouseup', onUp)
    return () => {
      el.removeEventListener('mousedown', onDown)
      document.removeEventListener('mouseup', onUp)
    }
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
  }, [layout, totalN, setFit, setFitPage, zoomBy])

  useEffect(() => {
    if (!ready) return
    const el = scrollRef.current
    if (!el) return
    const onUserScroll = () => {
      cancelGlide()
    }
    el.addEventListener('touchstart', onUserScroll, { passive: true })
    el.addEventListener('pointerdown', onUserScroll, { passive: true })
    return () => {
      el.removeEventListener('touchstart', onUserScroll)
      el.removeEventListener('pointerdown', onUserScroll)
    }
  }, [ready, cancelGlide])

  useEffect(() => {
    const el = scrollRef.current
    if (!el || !ready) return
    document.addEventListener('wheel', onWheel, { capture: true, passive: false })
    return () => {
      document.removeEventListener('wheel', onWheel, { capture: true })
    }
  }, [ready, onWheel])

  const isDistraction = useReader((s) => s.distractionFree)
  const toggleFullscreen = useCallback(() => {
    const { distractionFree, setDistraction } = useReader.getState()
    const next = !distractionFree
    setDistraction(next)
    void setWindowFullscreen(next)
  }, [])

  const pdf = pdfRef.current
  const zoomMin = pct <= Math.round(SCALE_MIN * 100)
  const zoomMax = pct >= Math.round(SCALE_MAX * 100)
  const visualZoomFactor = visualScale === null || currentDocumentScale <= 0 ? 1 : visualScale / currentDocumentScale
  const visualZoomOrigin = zoomGestureOriginRef.current ?? (scrollRef.current?.clientHeight ?? 0) / 2
  const readerToolbar = (
    <div className="flex min-h-10 max-w-full items-center gap-1 overflow-x-auto rounded-md border border-slate-200/80 bg-white/90 px-2 py-0.5 text-[12px] text-slate-700 shadow-sm backdrop-blur dark:border-slate-700/80 dark:bg-slate-900/90 dark:text-slate-200">
      <span className="font-mono tabular-nums">{nearest}/{layout.offsets.length}</span>
      <button className="reader-tool-button" onClick={() => scrollToPage(nearest - 1)} disabled={nearest <= 1} title="Previous page" aria-label="Previous page"><ChevronLeft size={16} /></button>
      <input
        className="reader-page-input"
        value={pageInput}
        aria-label="Current page"
        inputMode="numeric"
        onFocus={() => { pageInputFocusedRef.current = true }}
        onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
        onBlur={() => { pageInputFocusedRef.current = false; commitPageInput() }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          else if (e.key === 'Escape') { setPageInput(String(nearest)); e.currentTarget.blur() }
        }}
      />
      <span className="shrink-0 text-slate-400">/ {layout.offsets.length}</span>
      <button className="reader-tool-button" onClick={() => scrollToPage(nearest + 1)} disabled={nearest >= layout.offsets.length} title="Next page" aria-label="Next page"><ChevronRight size={16} /></button>
      <span className="reader-toolbar-divider" />
      <button className="reader-tool-button" onClick={() => setSearchOpen((value) => !value)} title="Find in document (Ctrl+F)" aria-label="Find in document"><Search size={15} /></button>
      <span className="reader-toolbar-divider" />
      <button className="reader-tool-button" onClick={() => zoomBy(1 / 1.15)} disabled={zoomMin} title="Zoom out" aria-label="Zoom out"><ZoomOut size={15} /></button>
      <span className="min-w-11 text-center tabular-nums">{pct}%</span>
      <button className="reader-tool-button" onClick={() => zoomBy(1.15)} disabled={zoomMax} title="Zoom in" aria-label="Zoom in"><ZoomIn size={15} /></button>
      <button className={`reader-tool-label ${mode === 'fit-page' ? 'active' : ''}`} onClick={setFitPage} title="Fit to page">Fit</button>
      <button className={`reader-tool-label ${mode === 'fit-width' ? 'active' : ''}`} onClick={setFit} title="Fit to width">Width</button>
      <button className="reader-tool-button" onClick={rotatePage} title="Rotate clockwise" aria-label="Rotate clockwise"><RotateCw size={15} /></button>
      <span className="reader-toolbar-divider" />
      <button className="reader-tool-button" onClick={toggleFullscreen} title="Fullscreen" aria-label="Fullscreen">{fullscreen || isDistraction ? <Minimize size={15} /> : <Maximize size={15} />}</button>
    </div>
  )

  return (
    <div ref={scrollRef} className={`pdf-scroll reader-scroll relative h-full min-h-0 ${mode === 'fit-width' ? 'overflow-x-hidden overflow-y-auto' : 'overflow-auto'} bg-slate-200/70 dark:bg-slate-950 ${className ?? ''}`} style={{ overflowAnchor: 'none', overscrollBehaviorX: 'none' }}>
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
          <div
            className="relative mx-auto"
            style={{
              width: scrollW,
              height: layout.totalH,
              transform: visualZoomFactor === 1 ? undefined : `scale(${visualZoomFactor})`,
              transformOrigin: `50% ${visualZoomOrigin}px`,
              willChange: visualZoomFactor === 1 ? 'auto' : 'transform',
            }}
          >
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
                rotation={rotation}
              />
            ))}
          </div>

          {toolbarHost ? createPortal(readerToolbar, toolbarHost) : null}
          {searchOpen && (
            <div className="absolute right-5 top-16 z-20 flex items-center gap-2 rounded-md border border-slate-300 bg-white p-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900">
              <Search size={14} className="text-slate-400" />
              <input autoFocus value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void searchDocument() }} placeholder="Find in PDF" className="w-44 bg-transparent outline-none" aria-label="Find in PDF" />
              <span className="whitespace-nowrap text-slate-400">{searchStatus}</span>
              <button onClick={() => setSearchOpen(false)} title="Close search" aria-label="Close search"><X size={14} /></button>
            </div>
          )}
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
  rotation,
}: {
  index: number
  top: number
  left: number
  width: number
  height: number
  active: boolean
  pdf: PDFDocumentProxy | null
  rotation: number
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const wasActiveRef = useRef(false)
  const renderGenerationRef = useRef(0)

  useLayoutEffect(() => {
    const generation = ++renderGenerationRef.current
    const was = wasActiveRef.current
    wasActiveRef.current = active
    if (active && pdf) {
      // Stretch the last complete raster into the new slot synchronously.
      // The replacement canvas is swapped in only after the new render is
      // complete, so releasing a zoom gesture cannot flash or jump.
      if (canvasRef.current) {
        canvasRef.current.style.width = `${Math.ceil(width)}px`
        canvasRef.current.style.height = `${Math.ceil(height)}px`
      }
      if (textLayerRef.current) textLayerRef.current.style.visibility = 'hidden'
      renderPage(index, width, rotation, pdf, canvasRef.current, textLayerRef.current, () => generation === renderGenerationRef.current)
    } else if (was) {
      const c = canvasRef.current
      const t = textLayerRef.current
      if (c) {
        c.width = 0
        c.height = 0
      }
      if (t) t.innerHTML = ''
      if (t) t.style.visibility = 'visible'
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index, width, height, pdf, rotation])

  return (
    <div data-page={index + 1} className="absolute" style={{ top, left, width, height }}>
      <div className="relative h-full w-full">
        <canvas ref={canvasRef} className="block bg-white shadow-[0_2px_18px_rgba(15,23,42,0.16)]" />
        <div ref={textLayerRef} className="pdf-text-layer pointer-events-auto absolute left-0 top-0 z-10" />
      </div>
    </div>
  )
}

// Keep two visible pages rendering at once so a two-page viewport catches up
// quickly, while avoiding a large burst of canvas work during fast scrolling.
const renderQueue: Array<() => Promise<void>> = []
let renderRunning = 0
const MAX_CONCURRENT_RENDERS = 2

function enqueue(fn: () => Promise<void>) {
  renderQueue.push(fn)
  pumpRenderQueue()
}

function pumpRenderQueue() {
  while (renderRunning < MAX_CONCURRENT_RENDERS && renderQueue.length) {
    const job = renderQueue.shift()
    if (!job) return
    renderRunning += 1
    void job().finally(() => {
      renderRunning -= 1
      pumpRenderQueue()
    })
  }
}

async function renderPage(
  index: number,
  width: number,
  rotation: number,
  pdf: PDFDocumentProxy,
  canvas: HTMLCanvasElement | null,
  textLayer: HTMLDivElement | null,
  isCurrent: () => boolean,
) {
  if (!canvas || !textLayer) return
  const w = Math.max(60, Math.floor(width))
  enqueue(async () => {
    let page: pdfjsLib.PDFPageProxy | null = null
    try {
      page = await pdf.getPage(index + 1)
      const v1 = page.getViewport({ scale: 1 })
      const scale = w / (v1.width || 1)
      const viewport = page.getViewport({ scale, rotation })
      if (!isCurrent()) return
      let outputScale = Math.min(3, window.devicePixelRatio || 1)
      const cssW = Math.ceil(viewport.width)
      const cssH = Math.ceil(viewport.height)
      if (cssW * cssH * outputScale * outputScale > MAX_CANVAS_PX) {
        outputScale = Math.max(1, Math.sqrt(MAX_CANVAS_PX / (cssW * cssH)))
      }
      const renderCanvas = document.createElement('canvas')
      renderCanvas.width = Math.floor(cssW * outputScale)
      renderCanvas.height = Math.floor(cssH * outputScale)
      const ctx = renderCanvas.getContext('2d')
      if (!ctx) return
      ctx.setTransform(outputScale, 0, 0, outputScale, 0, 0)
      await page.render({ canvasContext: ctx, viewport } as Parameters<typeof page.render>[0]).promise
      if (!isCurrent()) return
      const textContent = await page.getTextContent()
      if (!isCurrent()) return
      const stagedTextLayer = document.createElement('div')
      stagedTextLayer.className = 'pdf-text-layer'
      stagedTextLayer.style.width = `${cssW}px`
      stagedTextLayer.style.height = `${cssH}px`
      stagedTextLayer.style.setProperty('--total-scale-factor', String(viewport.scale))
      await new pdfjsLib.TextLayer({
        textContentSource: textContent,
        container: stagedTextLayer,
        viewport,
      } as unknown as ConstructorParameters<typeof pdfjsLib.TextLayer>[0]).render()
      if (!isCurrent()) return

      // Swap both layers only after the new zoom is complete. This avoids a
      // blank/fuzzy frame while the user is still pinching or scrolling.
      canvas.width = renderCanvas.width
      canvas.height = renderCanvas.height
      canvas.style.width = `${cssW}px`
      canvas.style.height = `${cssH}px`
      const displayCtx = canvas.getContext('2d')
      if (!displayCtx) return
      displayCtx.drawImage(renderCanvas, 0, 0)
      textLayer.replaceChildren(...Array.from(stagedTextLayer.childNodes))
      textLayer.style.width = `${cssW}px`
      textLayer.style.height = `${cssH}px`
      textLayer.style.setProperty('--total-scale-factor', String(viewport.scale))
      textLayer.style.visibility = 'visible'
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
