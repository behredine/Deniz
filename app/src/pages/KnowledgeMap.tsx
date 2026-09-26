// Knowledge Map (Mind Map of the Book)
// Implements horizontal branching mind-map matching the exact design:
// Chapter Node -> Curly Bracket Fork Curve -> Subtopics -> Horizontal Line -> AI Explanations
// Displays all chapters of the book with AI Chapter & Subtopic Detection.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useAI } from '../stores/useAI'
import { useLibrary } from '../stores/useLibrary'
import { queryAll, exec } from '../lib/db'
import { detectDocumentChapters, generateSubtopicExplanation } from '../lib/ai/chapterDetection'
import type { Concept, Document, DocumentSection } from '../types'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import {
  BookOpen, Brain, ChevronDown, ChevronUp, ChevronsDownUp,
  ChevronsUpDown, ExternalLink, Focus, Layers, Loader2, RefreshCw,
  Search, Sparkles, ZoomIn, ZoomOut, ArrowRight
} from 'lucide-react'
import { clsx } from 'clsx'

interface SubtopicData {
  id: string
  title: string
  page?: number
  explanation: string
  keyPoints: string[]
  isGenerating?: boolean
}

interface ChapterData {
  id: string
  number: string
  title: string
  page?: number
  endPage?: number
  subtopics: SubtopicData[]
}

interface LayoutItem {
  chapter: ChapterData
  chapterBox: { x: number; y: number; w: number; h: number; centerY: number }
  subtopics: Array<{
    sub: SubtopicData
    box: { x: number; y: number; w: number; h: number; centerY: number }
    explanationBox: { x: number; y: number; w: number; h: number; centerY: number }
    forkPath: string
    linePath: string
  }>
  height: number
  topY: number
}

// Visual dimensions matching the diagram style
const CHAPTER_W = 240
const CHAPTER_H = 68
const FORK_GAP = 95
const SUBTOPIC_W = 270
const LINE_GAP = 80
const EXPLANATION_W = 390
const ROW_GAP = 28
const CHAPTER_GAP = 85
const PAD_LEFT = 50
const PAD_TOP = 40

function parseExplanation(def?: string | null): { summary: string; keyPoints: string[] } {
  if (!def || !def.trim()) {
    return {
      summary: 'AI explanation can be generated based on the source text in this chapter.',
      keyPoints: [],
    }
  }
  try {
    if (def.trim().startsWith('{')) {
      const parsed = JSON.parse(def) as { summary?: string; explanation?: string; key_points?: string[] }
      return {
        summary: parsed.summary || parsed.explanation || def,
        keyPoints: Array.isArray(parsed.key_points) ? parsed.key_points : [],
      }
    }
  } catch {
    /* fallback to plain text */
  }
  return { summary: def, keyPoints: [] }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v))
}

export function KnowledgeMapPage({ documentId: initialDocId }: { documentId?: string }) {
  const setRoute = useApp((s) => s.setRoute)
  const ai = useAI()
  const library = useLibrary()

  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const documentId = initialDocId || selectedDocId || library.documents[0]?.id || ''

  const [doc, setDoc] = useState<Document | null>(null)
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [expandedExplanations, setExpandedExplanations] = useState<Set<string>>(new Set())
  const [selectedChapterTab, setSelectedChapterTab] = useState<string>('all') // 'all' or chapterId
  const [zoom, setZoom] = useState(1)
  const [searchQuery, setSearchQuery] = useState('')

  // AI Detection State
  const [detecting, setDetecting] = useState(false)
  const [detectStage, setDetectStage] = useState('')
  const [generatingSubId, setGeneratingSubId] = useState<string | null>(null)

  const containerRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null)

  // Load document, sections, and concepts
  const loadData = useCallback(async () => {
    if (!documentId) return
    const [docs, secs, cons] = await Promise.all([
      queryAll<Document>('SELECT * FROM documents WHERE id = ?1', [documentId]),
      queryAll<DocumentSection>(
        'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
        [documentId],
      ),
      queryAll<Concept>('SELECT * FROM concepts WHERE document_id = ?1 ORDER BY order_index', [documentId]),
    ])
    setDoc(docs[0] || null)
    setSections(secs)
    setConcepts(cons)
  }, [documentId])

  useEffect(() => {
    let active = true
    if (!documentId) return
    void (async () => {
      const [docs, secs, cons] = await Promise.all([
        queryAll<Document>('SELECT * FROM documents WHERE id = ?1', [documentId]),
        queryAll<DocumentSection>(
          'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
          [documentId],
        ),
        queryAll<Concept>('SELECT * FROM concepts WHERE document_id = ?1 ORDER BY order_index', [documentId]),
      ])
      if (active) {
        setDoc(docs[0] || null)
        setSections(secs)
        setConcepts(cons)
      }
    })()
    return () => {
      active = false
    }
  }, [documentId])

  // Group sections into Chapters and Subtopics
  const chapters = useMemo<ChapterData[]>(() => {
    if (sections.length === 0) return []

    // Build concepts lookup by subtopic section_id or name
    const conceptMap = new Map<string, Concept>()
    for (const c of concepts) {
      if (c.section_id) conceptMap.set(c.section_id, c)
      conceptMap.set(c.name.trim().toLowerCase(), c)
    }

    // Chapters are top-level sections (level 1 or no parent)
    const chapterSecs = sections.filter((s) => !s.parent_id || s.level <= 1 || s.depth <= 1)
    const subtopicSecs = sections.filter((s) => s.parent_id && (s.level > 1 || s.depth > 1))

    return chapterSecs.map((ch, idx) => {
      // Find subtopics belonging to this chapter (by parent_id matching chapter id or title)
      const subs = subtopicSecs.filter((s) => s.parent_id === ch.id || s.parent_id === ch.title)

      // Parse chapter number and title
      let chNumber = `${idx + 1}`
      let chTitle = ch.title
      const match = ch.title.match(/^(?:chapter|part|unit)\s*([0-9ivxlcdm]+)?[:.\s\-–—]*(.*)$/i)
      if (match) {
        if (match[1]) chNumber = match[1]
        if (match[2]?.trim()) chTitle = match[2].trim()
      }

      const parsedSubs: SubtopicData[] = subs.map((s) => {
        const c = conceptMap.get(s.id) || conceptMap.get(s.title.trim().toLowerCase())
        const exp = parseExplanation(c?.definition)
        return {
          id: s.id,
          title: s.title,
          page: s.start_page ?? c?.page_number ?? ch.start_page,
          explanation: exp.summary,
          keyPoints: exp.keyPoints,
        }
      })

      // If chapter has no subtopics, provide an initial subtopic from concepts or chapter itself
      if (parsedSubs.length === 0) {
        const chapterConcepts = concepts.filter(
          (c) => c.section_id === ch.id || c.parent_id === ch.id,
        )
        if (chapterConcepts.length > 0) {
          for (const cc of chapterConcepts) {
            const exp = parseExplanation(cc.definition)
            parsedSubs.push({
              id: cc.id,
              title: cc.name,
              page: cc.page_number ?? ch.start_page,
              explanation: exp.summary,
              keyPoints: exp.keyPoints,
            })
          }
        } else {
          parsedSubs.push({
            id: `sub-${ch.id}-1`,
            title: `Core principles of ${chTitle}`,
            page: ch.start_page,
            explanation: `Key theoretical framework and foundational concepts for ${chTitle}.`,
            keyPoints: ['Theoretical foundation', 'Key definitions and methods'],
          })
        }
      }

      return {
        id: ch.id,
        number: chNumber,
        title: chTitle,
        page: ch.start_page,
        endPage: ch.end_page,
        subtopics: parsedSubs,
      }
    })
  }, [sections, concepts])

  // Filter chapters based on active tab and search query
  const displayedChapters = useMemo(() => {
    let list = chapters
    if (selectedChapterTab !== 'all') {
      list = list.filter((c) => c.id === selectedChapterTab)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim()
      list = list.map((c) => ({
        ...c,
        subtopics: c.subtopics.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.explanation.toLowerCase().includes(q) ||
            s.keyPoints.some((k) => k.toLowerCase().includes(q)),
        ),
      })).filter((c) => c.subtopics.length > 0 || c.title.toLowerCase().includes(q))
    }
    return list
  }, [chapters, selectedChapterTab, searchQuery])

  // Layout calculation: Positioning chapter nodes, curves, subtopic nodes, and explanation nodes
  const layout = useMemo(() => {
    let currentY = PAD_TOP
    const items: LayoutItem[] = []

    for (const ch of displayedChapters) {
      const subtopicLayouts: LayoutItem['subtopics'] = []
      let subY = currentY

      for (const sub of ch.subtopics) {
        const isExpanded = expandedExplanations.has(sub.id)
        // Dynamic height based on whether explanation is expanded or collapsed
        const expH = isExpanded ? Math.max(160, 95 + sub.keyPoints.length * 24) : 66
        const subH = 46
        const rowH = Math.max(subH, expH)

        const centerY = subY + rowH / 2

        const subX = PAD_LEFT + CHAPTER_W + FORK_GAP
        const expX = subX + SUBTOPIC_W + LINE_GAP

        const subBox = {
          x: subX,
          y: centerY - subH / 2,
          w: SUBTOPIC_W,
          h: subH,
          centerY,
        }

        const explanationBox = {
          x: expX,
          y: centerY - expH / 2,
          w: EXPLANATION_W,
          h: expH,
          centerY,
        }

        // Horizontal line from subtopic to explanation
        const linePath = `M ${subBox.x + subBox.w} ${centerY} L ${explanationBox.x} ${centerY}`

        subtopicLayouts.push({
          sub,
          box: subBox,
          explanationBox,
          forkPath: '', // calculated after chapter center Y is determined
          linePath,
        })

        subY += rowH + ROW_GAP
      }

      const totalSubsH = Math.max(CHAPTER_H, subY - currentY - ROW_GAP)
      const chapterCenterY = currentY + totalSubsH / 2

      const chapterBox = {
        x: PAD_LEFT,
        y: chapterCenterY - CHAPTER_H / 2,
        w: CHAPTER_W,
        h: CHAPTER_H,
        centerY: chapterCenterY,
      }

      // Smooth Organic Fork Curves (bracket curve) from Chapter to each Subtopic
      for (const s of subtopicLayouts) {
        const startX = chapterBox.x + chapterBox.w
        const startY = chapterBox.centerY
        const endX = s.box.x
        const endY = s.box.centerY
        const midX = startX + (endX - startX) * 0.48
        // Cubic Bézier curve matching the organic mind map fork
        s.forkPath = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
      }

      items.push({
        chapter: ch,
        chapterBox,
        subtopics: subtopicLayouts,
        height: totalSubsH,
        topY: currentY,
      })

      currentY += totalSubsH + CHAPTER_GAP
    }

    const stageW = PAD_LEFT + CHAPTER_W + FORK_GAP + SUBTOPIC_W + LINE_GAP + EXPLANATION_W + 80
    const stageH = Math.max(currentY, 600)

    return { items, stageW, stageH }
  }, [displayedChapters, expandedExplanations])

  // Fit to screen calculation
  const fit = useCallback(() => {
    const el = containerRef.current
    if (!el || layout.stageW <= 0) return
    const s = Math.min((el.clientWidth - 48) / layout.stageW, (el.clientHeight - 48) / layout.stageH)
    setZoom(clamp(s, 0.35, 1.1))
  }, [layout.stageW, layout.stageH])

  useEffect(() => {
    fit()
  }, [fit, selectedChapterTab])

  // Mouse wheel zoom (Ctrl+wheel)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return
      e.preventDefault()
      setZoom((z) => clamp(z + (e.deltaY < 0 ? 0.08 : -0.08), 0.3, 1.8))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Canvas Drag-to-Pan Handlers
  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('[data-interactive]')) return
    const el = containerRef.current
    if (!el) return
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop, moved: false }
    el.setPointerCapture(e.pointerId)
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current
    const el = containerRef.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
    el.scrollLeft = d.left - dx
    el.scrollTop = d.top - dy
  }
  const onPointerUp = () => {
    drag.current = null
  }

  // Jump to document page in Study view
  const goToPage = (page?: number) => {
    if (!page || !documentId) return
    void exec('UPDATE documents SET last_page = ?1 WHERE id = ?2', [page, documentId])
    setRoute({ name: 'study', documentId })
  }

  // Toggle individual AI explanation expansion
  const toggleExpandExplanation = (id: string) => {
    setExpandedExplanations((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  // Expand or collapse all
  const toggleAllExplanations = () => {
    const allIds = displayedChapters.flatMap((c) => c.subtopics.map((s) => s.id))
    if (expandedExplanations.size >= allIds.length / 2) {
      setExpandedExplanations(new Set())
    } else {
      setExpandedExplanations(new Set(allIds))
    }
  }

  // Trigger AI Chapter & Subtopic Detection
  const runChapterDetection = async () => {
    if (!documentId || detecting) return
    setDetecting(true)
    setDetectStage('Starting AI analysis…')
    try {
      const res = await detectDocumentChapters(documentId, (p) => {
        setDetectStage(p.stage)
      })
      await loadData()
      if (res.chapters.length > 0) {
        setSelectedChapterTab('all')
      }
    } catch (err) {
      console.error('Detection error:', err)
      alert(`Chapter detection encountered an issue: ${String(err)}`)
    } finally {
      setDetecting(false)
      setDetectStage('')
    }
  }

  // Regenerate explanation for a single subtopic with AI
  const handleRegenerateSubtopic = async (sub: SubtopicData, chapterTitle: string) => {
    if (!documentId || !ai.activeProvider) return
    setGeneratingSubId(sub.id)
    try {
      await generateSubtopicExplanation({
        documentId,
        subtopicId: sub.id,
        subtopicTitle: sub.title,
        chapterTitle,
        pageNumber: sub.page,
      })
      await loadData()
    } catch (err) {
      console.error('Regenerate subtopic error:', err)
    } finally {
      setGeneratingSubId(null)
    }
  }

  const hasAI = !!ai.activeProvider && ai.activeProvider.enabled
  const allExpanded =
    displayedChapters.length > 0 &&
    displayedChapters.every((c) => c.subtopics.every((s) => expandedExplanations.has(s.id)))

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Knowledge Map"
        subtitle={
          doc ? `${doc.title} · ${chapters.length} chapter${chapters.length === 1 ? '' : 's'}` : 'Select a document'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* Document Switcher Dropdown */}
            {library.documents.length > 1 && (
              <select
                value={documentId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="h-8 max-w-[180px] truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              >
                {library.documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            )}

            {/* AI Chapter Detection Button */}
            <Button
              variant="primary"
              size="sm"
              onClick={() => void runChapterDetection()}
              disabled={detecting}
              title="Detect all chapters, subtopics, and generate explanations using connected AI"
              className="gap-1.5 shadow-sm"
            >
              {detecting ? <Loader2 size={13} className="animate-spin text-white" /> : <Sparkles size={13} />}
              <span>{detecting ? detectStage || 'AI Detecting…' : 'Detect Chapters with AI'}</span>
            </Button>

            {/* Expand / Collapse All */}
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleAllExplanations}
              title={allExpanded ? 'Collapse all explanations' : 'Expand all explanations'}
            >
              {allExpanded ? <ChevronsDownUp size={13} /> : <ChevronsUpDown size={13} />}
              <span className="hidden sm:inline">{allExpanded ? 'Collapse all' : 'Expand all'}</span>
            </Button>

            {/* Zoom Controls */}
            <div className="flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom((z) => clamp(z - 0.1, 0.3, 1.8))}
                aria-label="Zoom out"
                className="h-7 w-7"
              >
                <ZoomOut size={13} />
              </Button>
              <span className="w-10 text-center font-mono text-[11px] text-slate-500">
                {Math.round(zoom * 100)}%
              </span>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setZoom((z) => clamp(z + 0.1, 0.3, 1.8))}
                aria-label="Zoom in"
                className="h-7 w-7"
              >
                <ZoomIn size={13} />
              </Button>
              <Button variant="ghost" size="icon" onClick={fit} title="Fit to window" className="h-7 w-7">
                <Focus size={13} />
              </Button>
            </div>

            {/* Return to Study */}
            {documentId && (
              <Button variant="secondary" size="sm" onClick={() => setRoute({ name: 'study', documentId })}>
                <BookOpen size={13} />
                <span className="hidden md:inline">Open reader</span>
              </Button>
            )}
          </div>
        }
      />

      {/* Chapter Tabs & Filter Bar */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-1.5 overflow-x-auto py-1">
          <button
            onClick={() => setSelectedChapterTab('all')}
            className={clsx(
              'flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              selectedChapterTab === 'all'
                ? 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 font-semibold'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
            )}
          >
            <Layers size={12} />
            <span>All Chapters ({chapters.length})</span>
          </button>

          {chapters.map((ch) => (
            <button
              key={ch.id}
              onClick={() => setSelectedChapterTab(ch.id)}
              className={clsx(
                'flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs transition-colors',
                selectedChapterTab === ch.id
                  ? 'bg-sky-50 font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800',
              )}
            >
              <span className="opacity-70">Ch.{ch.number}</span>
              <span className="max-w-[130px] truncate">{ch.title}</span>
            </button>
          ))}
        </div>

        {/* Search Input */}
        <div className="relative ml-3 hidden sm:block">
          <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search topics…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-7 w-36 rounded-md border border-slate-200 bg-slate-50 pl-7 pr-2 text-xs focus:w-48 focus:border-sky-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>
      </div>

      {/* Main Mind Map Canvas */}
      <div
        ref={containerRef}
        className="relative flex-1 cursor-grab overflow-auto active:cursor-grabbing bg-slate-50/70 dark:bg-slate-950"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {chapters.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-50 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
              <Brain size={24} />
            </div>
            <h3 className="text-sm font-semibold">No Chapters Detected Yet</h3>
            <p className="max-w-md text-xs text-slate-400">
              Deniz can analyze this book with AI to detect all chapters, extract their subtopics, and generate
              short, precise explanations.
            </p>
            <Button
              variant="primary"
              size="sm"
              onClick={() => void runChapterDetection()}
              disabled={detecting}
              className="mt-1"
            >
              {detecting ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {detecting ? detectStage || 'Analyzing document…' : 'Detect Chapters with AI'}
            </Button>
          </div>
        ) : (
          <div
            style={{
              width: layout.stageW * zoom,
              height: layout.stageH * zoom,
              minWidth: '100%',
              minHeight: '100%',
            }}
          >
            <div
              className="relative origin-top-left"
              style={{
                width: layout.stageW,
                height: layout.stageH,
                transform: `scale(${zoom})`,
              }}
            >
              {/* SVG Connectors: Fork Curves & Straight Lines */}
              <svg
                className="pointer-events-none absolute left-0 top-0"
                width={layout.stageW}
                height={layout.stageH}
                aria-hidden="true"
              >
                <defs>
                  {/* Subtle drop shadow or markers if needed */}
                  <marker
                    id="dot"
                    viewBox="0 0 10 10"
                    refX="5"
                    refY="5"
                    markerWidth="4"
                    markerHeight="4"
                  >
                    <circle cx="5" cy="5" r="4" fill="#94a3b8" />
                  </marker>
                </defs>

                {layout.items.map((item) => (
                  <g key={`connectors-${item.chapter.id}`}>
                    {item.subtopics.map((s) => (
                      <g key={`paths-${s.sub.id}`}>
                        {/* 1. Curved Bracket / Fork Curve from Chapter to Subtopic */}
                        <path
                          d={s.forkPath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          className="text-slate-400 dark:text-slate-600 transition-colors"
                        />
                        {/* 2. Straight Horizontal Line from Subtopic to AI Explanation */}
                        <path
                          d={s.linePath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.0"
                          strokeLinecap="round"
                          className="text-slate-400 dark:text-slate-600 transition-colors"
                        />
                      </g>
                    ))}
                  </g>
                ))}
              </svg>

              {/* Render Nodes for each Chapter */}
              {layout.items.map((item) => {
                const ch = item.chapter
                const chBox = item.chapterBox

                return (
                  <div key={ch.id} className="contents">
                    {/* Chapter Node (Leftmost) */}
                    <div
                      data-interactive
                      style={{
                        left: chBox.x,
                        top: chBox.y,
                        width: chBox.w,
                        height: chBox.h,
                      }}
                      className="absolute z-10 flex flex-col justify-center rounded-xl border border-slate-300/80 bg-white px-3.5 py-2 shadow-sm transition-all hover:border-sky-400 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-sky-500"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-sky-700 dark:text-sky-400">
                          Chapter {ch.number}
                        </span>
                        {ch.page !== undefined && (
                          <button
                            onClick={() => goToPage(ch.page)}
                            className="flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10px] text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-800 dark:hover:text-sky-300"
                            title={`Jump to Page ${ch.page}`}
                          >
                            p.{ch.page}
                            {ch.endPage ? `–${ch.endPage}` : ''}
                            <ArrowRight size={9} />
                          </button>
                        )}
                      </div>
                      <div
                        onClick={() => goToPage(ch.page)}
                        className="cursor-pointer truncate text-[14.5px] font-bold tracking-tight text-slate-900 hover:text-sky-600 dark:text-white dark:hover:text-sky-400"
                        title={ch.title}
                      >
                        {ch.title}
                      </div>
                    </div>

                    {/* Subtopics & Explanations */}
                    {item.subtopics.map(({ sub, box: subBox, explanationBox: expBox }) => {
                      const isExpanded = expandedExplanations.has(sub.id)
                      const isGeneratingThis = generatingSubId === sub.id

                      return (
                        <div key={sub.id} className="contents">
                          {/* Subtopic Node */}
                          <div
                            data-interactive
                            style={{
                              left: subBox.x,
                              top: subBox.y,
                              width: subBox.w,
                              height: subBox.h,
                            }}
                            className="absolute z-10 flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 shadow-sm transition-all hover:border-sky-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/95 dark:hover:border-slate-700"
                          >
                            <span
                              onClick={() => goToPage(sub.page)}
                              className="cursor-pointer truncate text-[12.5px] font-semibold text-slate-800 hover:text-sky-600 dark:text-slate-200 dark:hover:text-sky-400"
                              title={sub.title}
                            >
                              {sub.title}
                            </span>
                            {sub.page !== undefined && (
                              <button
                                onClick={() => goToPage(sub.page)}
                                className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[9.5px] text-slate-500 hover:bg-sky-50 hover:text-sky-600 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-sky-950 dark:hover:text-sky-300"
                                title={`Jump to Page ${sub.page}`}
                              >
                                p.{sub.page}
                              </button>
                            )}
                          </div>

                          {/* AI Explanation Node (Rightmost, Expandable) */}
                          <div
                            data-interactive
                            style={{
                              left: expBox.x,
                              top: expBox.y,
                              width: expBox.w,
                              height: expBox.h,
                            }}
                            className={clsx(
                              'absolute z-10 flex flex-col justify-between overflow-hidden rounded-xl border transition-all shadow-sm',
                              isExpanded
                                ? 'border-sky-300/90 bg-gradient-to-br from-white to-sky-50/30 p-3.5 shadow-md shadow-sky-500/5 dark:border-sky-500/40 dark:from-slate-900 dark:to-sky-950/20'
                                : 'border-slate-200/90 bg-white/90 p-2.5 hover:border-sky-300 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-slate-700',
                            )}
                          >
                            {/* Header row: badge and expand/collapse button */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
                                <Sparkles size={10} />
                                AI Explanation
                              </span>

                              <div className="flex items-center gap-1">
                                {hasAI && (
                                  <button
                                    onClick={() => void handleRegenerateSubtopic(sub, ch.title)}
                                    disabled={isGeneratingThis}
                                    title="Regenerate explanation with AI"
                                    className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-slate-800"
                                  >
                                    <RefreshCw
                                      size={10}
                                      className={clsx(isGeneratingThis && 'animate-spin text-sky-500')}
                                    />
                                  </button>
                                )}
                                <button
                                  onClick={() => toggleExpandExplanation(sub.id)}
                                  className="flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-sky-50 hover:text-sky-600 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-sky-950 dark:hover:text-sky-300"
                                >
                                  <span>{isExpanded ? 'Less' : 'Expand'}</span>
                                  {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                                </button>
                              </div>
                            </div>

                            {/* Short & Precise Explanation */}
                            <div
                              className={clsx(
                                'text-[12px] leading-relaxed text-slate-700 dark:text-slate-300',
                                !isExpanded && 'line-clamp-2',
                              )}
                            >
                              {isGeneratingThis ? (
                                <span className="flex items-center gap-1.5 text-xs text-sky-600 dark:text-sky-400">
                                  <Loader2 size={11} className="animate-spin" />
                                  Regenerating explanation based on book source…
                                </span>
                              ) : (
                                sub.explanation
                              )}
                            </div>

                            {/* Expanded Details: Key Points & Quick Actions */}
                            {isExpanded && (
                              <div className="mt-2.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                                {sub.keyPoints.length > 0 && (
                                  <div className="mb-2 space-y-1">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                      Key Takeaways from Source:
                                    </span>
                                    <ul className="space-y-1 pl-3 text-[11px] text-slate-600 dark:text-slate-400">
                                      {sub.keyPoints.map((pt, ki) => (
                                        <li key={ki} className="list-disc">
                                          {pt}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                <div className="flex items-center justify-between pt-1 text-[11px]">
                                  {sub.page && (
                                    <button
                                      onClick={() => goToPage(sub.page)}
                                      className="flex items-center gap-1 text-sky-600 hover:underline dark:text-sky-400"
                                    >
                                      <span>Read in Document (Page {sub.page})</span>
                                      <ExternalLink size={10} />
                                    </button>
                                  )}
                                  <button
                                    onClick={() => {
                                      goToPage(sub.page)
                                      // Switch route to study and open tutor panel
                                      useApp.getState().setRoute({ name: 'study', documentId })
                                    }}
                                    className="ml-auto flex items-center gap-1 text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400"
                                  >
                                    <Brain size={11} />
                                    <span>Ask AI Tutor</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Footer Info & Legend Bar */}
      <div className="flex h-9 shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 text-[11px] text-slate-400 dark:border-slate-800 dark:bg-slate-900">
        <span className="flex items-center gap-2">
          <span>Drag to pan · scroll or Ctrl+wheel to zoom</span>
          <span className="hidden sm:inline">· Click page numbers to jump directly into reader</span>
        </span>

        <span className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-900 dark:bg-slate-100" />
            <span>Chapter</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-400" />
            <span>Subtopic</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            <span>AI Explanation</span>
          </span>
          {hasAI && (
            <span className="hidden md:flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>AI Connected ({ai.activeProvider?.kind})</span>
            </span>
          )}
        </span>
      </div>
    </div>
  )
}