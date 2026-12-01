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
import { collectSelectionText, isInsideDocumentText } from './selection'

import { ensurePdfWorker } from '../../lib/pdfWorker'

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
  const docId = useReader((s) => s.document?.id)
  const [scale, setScale] = useState(() => {
    try {
      const s = docId && typeof localStorage !== 'undefined' ? localStorage.getItem('deniz_pdf_scale_' + docId) : null
      return s ? clampScale(Number.parseFloat(s)) : 1
    } catch {
      return 1
    }
  })
  const [mode, setMode] = useState<'fit-width' | 'fit-page' | 'custom'>(() => {
    try {
      const m = docId && typeof localStorage !== 'undefined' ? localStorage.getItem('deniz_pdf_mode_' + docId) : null
      return (m === 'fit-width' || m === 'fit-page' || m === 'custom') ? m : 'fit-width'
    } catch {
      return 'fit-width'
    }
  })

  useEffect(() => {
    if (!docId || typeof localStorage === 'undefined') return
    try {
      localStorage.setItem('deniz_pdf_scale_' + docId, String(scale))
      localStorage.setItem('deniz_pdf_mode_' + docId, mode)
    } catch {}
  }, [docId, scale, mode])
  const [total, setTotal] = useState(totalPages ?? 0)
  const [scrollW, setScrollW] = useState(1024)
  const [scrollH, setScrollH] = useState(768)
  const [dims, setDims] = useState<Array<{ w: number; h: number } | null>>([])
  const [range, setRange] = useState<[number, number]>([0, 0])
  const [nearest, setNearest] = useState(pageNumber)
  const [fullscreen, setFullscreen] = useState(false)
  const [retryNonce, setRetryNonce] = useState(0)
  const [rotation, setRotation] = useState(0)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchStatus, setSearchStatus] = useState('')
  const [pageInput, setPageInput] = useState(String(pageNumber))
  const [toolbarHost, setToolbarHost] = useState<HTMLElement | null>(null)
  const pageInputFocusedRef = useRef(false)

  useEffect(() => {
    setToolbarHost(document.getElementById('study-reader-tools'))
  }, [])

  const baseRef = useRef<{ w: number; h: number } | null>(null)
  const readyRef = useRef(false)
  const rangeRef = useRef<[number, number]>([0, 0])
  const nearestRef = useRef(pageNumber)
  const actionAnchorRef = useRef<{ page: number; ratioY: number; focusY: number } | null>(null)
  const captureAnchorRef = useRef<(focusY?: number) => { page: number; ratioY: number; focusY: number } | null>(() => null)
  const isAdjustingScrollRef = useRef(false)
  const navTimer = useRef<number | null>(null)
  const lastEmittedPage = useRef(pageNumber)
  const restoredRef = useRef(false)
  const glideRef = useRef<{ raf: number } | null>(null)
  const pinchPointersRef = useRef(new Map<number, { x: number; y: number }>())
  const pinchStartRef = useRef<{ distance: number; scale: number; focusY: number } | null>(null)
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
    setMode('fit-width')
    setRotation(0)
    setSearchQuery('')
    setSearchStatus('')
    pdfRef.current = null
    baseRef.current = null
    setDims([])
    setTotal(totalPages ?? 0)
    rangeRef.current = [0, 0]
    nearestRef.current = pageNumber
    setNearest(pageNumber)
    setPageInput(String(pageNumber))
    readyRef.current = false
    restoredRef.current = false
    isAdjustingScrollRef.current = false
    actionAnchorRef.current = null
    cancelGlide()
    void (async () => {
      try {
        ensurePdfWorker()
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

  // Capture the spot currently under the reader's center (or focal point)
  // so a view change can return the reader to the exact same place.
  captureAnchorRef.current = (focalPointY?: number) => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0) return null
    const focusY = focalPointY ?? el.clientHeight / 2
    const docY = el.scrollTop + focusY

    // Find which page is under docY
    let pageIndex = 0
    for (let i = 0; i < layout.offsets.length; i++) {
      const top = layout.offsets[i]
      const bottom = top + layout.heights[i] + PAGE_GAP
      if (docY >= top && docY <= bottom) {
        pageIndex = i
        break
      }
      if (docY < top) {
        pageIndex = Math.max(0, i - 1)
        break
      }
      if (i === layout.offsets.length - 1) {
        pageIndex = i
      }
    }
    const pageTop = layout.offsets[pageIndex]
    const pageH = Math.max(1, layout.heights[pageIndex])
    const ratioY = Math.max(0, Math.min(1, (docY - pageTop) / pageH))
    return {
      page: pageIndex + 1,
      ratioY,
      focusY,
    }
  }

  // After a zoom / fit / resize, keep the reader anchored on the exact focal spot.
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !readyRef.current) return
    const anchor = actionAnchorRef.current
    actionAnchorRef.current = null
    if (anchor && anchor.page >= 1 && anchor.page <= layout.offsets.length) {
      isAdjustingScrollRef.current = true
      const pageIdx = anchor.page - 1
      const targetDocY = layout.offsets[pageIdx] + layout.heights[pageIdx] * anchor.ratioY
      const nextScrollTop = Math.max(0, targetDocY - anchor.focusY)
      el.scrollTop = nextScrollTop
      nearestRef.current = anchor.page
      setNearest(anchor.page)
      lastEmittedPage.current = anchor.page
      requestAnimationFrame(() => {
        isAdjustingScrollRef.current = false
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scale, mode, scrollW, scrollH, rotation, ready, layout.totalH])

  // Mount-time page restore: snap instantly to target page before browser paints
  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el || !ready || restoredRef.current) return
    if (layout.offsets.length === 0) return
    const target = Math.max(1, Math.min(layout.offsets.length, pageNumber))
    const top = Math.max(0, layout.offsets[target - 1] - 12)
    el.scrollTop = top
    restoredRef.current = true
    nearestRef.current = target
    setNearest(target)
    lastEmittedPage.current = target
  }, [ready, pageNumber, layout])

  // Programmatic navigation (keyboard/outline jumps) glides smoothly once restored.
  useEffect(() => {
    const el = scrollRef.current
    if (!el || !ready || !restoredRef.current) return
    if (nearestRef.current === pageNumber) return
    if (pageNumber >= 1 && pageNumber <= layout.offsets.length) {
      if (pageAt(el.scrollTop) === pageNumber) return
      const top = Math.max(0, layout.offsets[pageNumber - 1] - 12)
      glideTo(top)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNumber, ready])

  // Scroll handler: visible range + active page indicator.
  const emitNavRef = useRef<() => void>(() => {})
  emitNavRef.current = () => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0 || isAdjustingScrollRef.current || !restoredRef.current) return
    const p = Math.max(1, Math.min(layout.offsets.length, pageAt(el.scrollTop)))
    if (p === lastEmittedPage.current) return
    lastEmittedPage.current = p
    onNavigateRef.current?.(p)
  }
  const scheduleNav = () => {
    if (isAdjustingScrollRef.current || !restoredRef.current) return
    if (navTimer.current) window.clearTimeout(navTimer.current)
    navTimer.current = window.setTimeout(() => emitNavRef.current(), 140)
  }

  const onScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el || layout.offsets.length === 0) return
    if (!restoredRef.current || isAdjustingScrollRef.current) return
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
  // Intercept Ctrl+wheel (pinch/trackpad zoom or Ctrl+mousewheel) and zoom around cursor.
  const onWheel = useCallback(
    (event: WheelEvent) => {
      const el = scrollRef.current
      if (!el || !el.contains(event.target as Node)) return
      if (event.ctrlKey || event.metaKey || event.deltaZ !== 0) {
        event.preventDefault()
        event.stopPropagation()
        const wheelEvent = event as WheelEvent & { wheelDeltaY?: number; wheelDeltaX?: number }
        const delta = event.deltaY || -(wheelEvent.wheelDeltaY ?? 0) || event.deltaX || -(wheelEvent.wheelDeltaX ?? 0)
        if (delta) {
          const rect = el.getBoundingClientRect()
          const mouseY = event.clientY - rect.top
          actionAnchorRef.current = captureAnchorRef.current?.(mouseY) ?? actionAnchorRef.current
          const factor = Math.pow(1.15, -delta / 50)
          setScale((cur) => {
            const prev = modeRef.current === 'custom' ? cur : commonWRef.current / (baseRef.current?.w || 1)
            return clampScale(Math.round(prev * factor * 100) / 100)
          })
          setMode('custom')
        }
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

  const navigateToPageRef = useRef<(p: number) => void>(() => {})
  navigateToPageRef.current = (p: number) => {
    scrollToPage(p)
    onNavigateRef.current?.(p)
  }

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

  // Two-finger touch pinch on touch devices.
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
        const values = [...pointers.values()]
        const centerY = (values[0].y + values[1].y) / 2
        const rect = el.getBoundingClientRect()
        const focusY = centerY - rect.top
        actionAnchorRef.current = captureAnchorRef.current?.(focusY) ?? actionAnchorRef.current
        pinchStartRef.current = {
          distance: distance(),
          scale: modeRef.current === 'custom' ? scaleRef.current : commonWRef.current / (baseRef.current?.w || 1),
          focusY,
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
      actionAnchorRef.current = captureAnchorRef.current?.(start.focusY) ?? actionAnchorRef.current
      setScale(clampScale(Math.round(start.scale * (current / start.distance) * 100) / 100))
      setMode('custom')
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
  }, [ready])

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
      if (target?.closest('.pdf-text-layer, .pdf-link-layer, button, input, textarea, [role="dialog"]')) return
      window.getSelection()?.removeAllRanges()
    }
    const onUp = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target && target.closest('.pdf-link-layer, button, aside, [role="dialog"], input, textarea, nav')) return
      const sel = window.getSelection()
      if (!sel || sel.isCollapsed) return
      // Read only the spans pdf.js actually rendered text into. Using
      // Selection.toString() here would also pick up the full-page overlay
      // boxes of blank pages that the drag passed over.
      const txt = collectSelectionText(sel, el)
      if (txt.length > 2) {
        onSelectRef.current?.(txt.slice(0, 3000))
      } else if (sel.anchorNode && !isInsideDocumentText(sel.anchorNode, el)) {
        // A drag that only grazed chrome or an empty page is not a selection.
        sel.removeAllRanges()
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
                onNavigatePage={(p) => navigateToPageRef.current(p)}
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
  onNavigatePage,
}: {
  index: number
  top: number
  left: number
  width: number
  height: number
  active: boolean
  pdf: PDFDocumentProxy | null
  rotation: number
  onNavigatePage: (page: number) => void
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const textLayerRef = useRef<HTMLDivElement>(null)
  const linkLayerRef = useRef<HTMLDivElement>(null)
  const wasActiveRef = useRef(false)
  const renderGenerationRef = useRef(0)
  const renderedWidthRef = useRef<number>(width)

  useLayoutEffect(() => {
    const generation = ++renderGenerationRef.current
    const was = wasActiveRef.current
    wasActiveRef.current = active
    if (active && pdf) {
      // Stretch the last complete raster into the new slot synchronously.
      // The replacement canvas is swapped in only after the new render is
      // complete, so zooming cannot flash white or flicker text.
      if (canvasRef.current) {
        canvasRef.current.style.width = `${Math.ceil(width)}px`
        canvasRef.current.style.height = `${Math.ceil(height)}px`
      }
      if (renderedWidthRef.current && renderedWidthRef.current > 0 && Math.abs(renderedWidthRef.current - width) > 1) {
        const s = width / renderedWidthRef.current
        if (textLayerRef.current) {
          textLayerRef.current.style.transform = `scale(${s})`
          textLayerRef.current.style.transformOrigin = '0 0'
        }
        if (linkLayerRef.current) {
          linkLayerRef.current.style.transform = `scale(${s})`
          linkLayerRef.current.style.transformOrigin = '0 0'
        }
      }
      renderPage(
        index,
        width,
        rotation,
        pdf,
        canvasRef.current,
        textLayerRef.current,
        linkLayerRef.current,
        onNavigatePage,
        () => generation === renderGenerationRef.current,
        renderedWidthRef,
      )
    } else if (was) {
      const c = canvasRef.current
      const t = textLayerRef.current
      const l = linkLayerRef.current
      if (c) {
        c.width = 0
        c.height = 0
      }
      if (t) {
        t.innerHTML = ''
        t.style.transform = ''
      }
      if (l) {
        l.innerHTML = ''
        l.style.transform = ''
      }
      renderedWidthRef.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, index, width, height, pdf, rotation])

  return (
    <div data-page={index + 1} className="absolute" style={{ top, left, width, height }}>
      <div className="relative h-full w-full">
        <canvas ref={canvasRef} className="block bg-white shadow-[0_2px_18px_rgba(15,23,42,0.16)]" />
        <div ref={textLayerRef} className="pdf-text-layer pointer-events-auto absolute left-0 top-0 z-10" />
        <div ref={linkLayerRef} className="pdf-link-layer pointer-events-none absolute left-0 top-0 z-20" />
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

async function resolvePdfDestinationPage(pdf: PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    let resolved = dest
    if (typeof resolved === 'string') {
      resolved = await pdf.getDestination(resolved)
    }
    if (!Array.isArray(resolved) || resolved.length === 0) return null
    const ref = resolved[0]
    if (typeof ref === 'number') {
      return ref + 1
    }
    if (ref && typeof ref === 'object') {
      const idx = await pdf.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0])
      return idx + 1
    }
  } catch {
    // Unresolvable or malformed destination.
  }
  return null
}

async function openExternalUrl(url: string): Promise<void> {
  try {
    const parsed = new URL(url)
    if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) return
  } catch {
    return
  }
  try {
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      const shell = await import('@tauri-apps/plugin-shell')
      await shell.open(url)
      return
    }
  } catch {
    // Fall back to window.open.
  }
  window.open(url, '_blank', 'noopener,noreferrer')
}

async function renderPage(
  index: number,
  width: number,
  rotation: number,
  pdf: PDFDocumentProxy,
  canvas: HTMLCanvasElement | null,
  textLayer: HTMLDivElement | null,
  linkLayer: HTMLDivElement | null,
  onNavigatePage: (page: number) => void,
  isCurrent: () => boolean,
  renderedWidthRef?: React.MutableRefObject<number>,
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

      // Build clickable link annotations (internal TOC / cross-references + external URLs).
      const linkNodes: HTMLAnchorElement[] = []
      if (linkLayer) {
        try {
          const annotations = await page.getAnnotations()
          if (!isCurrent()) return
          for (const annot of annotations) {
            if (annot.subtype !== 'Link' || !Array.isArray(annot.rect) || annot.rect.length < 4) continue
            const [vx1, vy1] = viewport.convertToViewportPoint(annot.rect[0], annot.rect[1])
            const [vx2, vy2] = viewport.convertToViewportPoint(annot.rect[2], annot.rect[3])
            const rectLeft = Math.min(vx1, vx2)
            const rectTop = Math.min(vy1, vy2)
            const rectW = Math.abs(vx2 - vx1)
            const rectH = Math.abs(vy2 - vy1)
            if (rectW < 2 || rectH < 2) continue

            const hasDest = annot.dest !== undefined && annot.dest !== null
            const rawUrl = typeof annot.url === 'string' && annot.url
              ? annot.url
              : (typeof annot.unsafeUrl === 'string' ? annot.unsafeUrl : '')

            if (!hasDest && !rawUrl) continue

            const a = document.createElement('a')
            a.style.position = 'absolute'
            a.style.left = `${rectLeft}px`
            a.style.top = `${rectTop}px`
            a.style.width = `${rectW}px`
            a.style.height = `${rectH}px`
            a.className = 'pointer-events-auto block cursor-pointer rounded-[2px] transition-colors hover:bg-sky-500/15 focus-visible:outline-2 focus-visible:outline-sky-500'

            if (hasDest) {
              a.href = '#'
              a.setAttribute('aria-label', 'Jump to section in PDF')
              const dest = annot.dest
              a.addEventListener('click', (e) => {
                e.preventDefault()
                e.stopPropagation()
                void resolvePdfDestinationPage(pdf, dest).then((targetPage) => {
                  if (targetPage) onNavigatePage(targetPage)
                })
              })
            } else if (rawUrl) {
              a.href = rawUrl
              a.target = '_blank'
              a.rel = 'noopener noreferrer'
              a.title = rawUrl
              a.addEventListener('click', (e) => {
                e.preventDefault()
                e.stopPropagation()
                void openExternalUrl(rawUrl)
              })
            }

            linkNodes.push(a)
          }
        } catch {
          // Non-fatal: continue rendering page even if annotation parsing fails.
        }
      }

      // Swap all layers only after the new zoom is complete. This avoids a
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
      textLayer.style.transform = ''
      if (linkLayer) {
        linkLayer.replaceChildren(...linkNodes)
        linkLayer.style.width = `${cssW}px`
        linkLayer.style.height = `${cssH}px`
        linkLayer.style.transform = ''
      }
      if (renderedWidthRef) renderedWidthRef.current = cssW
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
