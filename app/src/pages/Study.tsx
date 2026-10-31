// Study page (spec §11, §31): the document reader with outline,
// selectable content, AI tutor side panel, and comprehension checks.
// Outline + tutor panel are overlay drawers so the reading area keeps
// full width; they auto-collapse on small windows and expand on wide ones.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useReader } from '../stores/useReader'
import type { Quiz } from '../types'
import { generateComprehensionCheck } from '../lib/ai'
import { useAI } from '../stores/useAI'
import { persistQuiz } from '../lib/learning'
import { Button } from '../components/ui/button'
import { BackButton } from '../components/layout/BackButton'
import { PdfView } from '../components/reader/PdfView'
import { TextView } from '../components/reader/TextView'
import { ComprehensionCheck } from '../components/reader/ComprehensionCheck'
import { TutorPanel } from '../components/ai/TutorPanel'
import { AskDenizFloatingButton } from '../components/reader/AskDenizFloatingButton'
import { getDocumentFile } from '../lib/readerFile'
import {
  BookOpen, ChevronLeft, ChevronRight, FileText, ListChecks,
  Maximize2, Minimize2, PanelRight, Moon, Sun, Zap, Terminal,
} from 'lucide-react'
import { clsx } from 'clsx'
import { formatDuration, setWindowFullscreen } from '../lib/platform'

type VwBucket = 'compact' | 'medium' | 'wide'

// Stable per-document blob URL cache so PdfView doesn't remount on re-renders.
const fileUrlCache = new Map<string, string>()

function bucketFor(width: number): VwBucket {
  if (width >= 1600) return 'wide'
  if (width >= 1180) return 'medium'
  return 'compact'
}

export function StudyPage({ documentId }: { documentId: string }) {
  const app = useApp()
  const reader = useReader()
  const ai = useAI()
  const { document, pages, currentPage, setPage, distractionFree } = reader
  const panelOpen = useReader((s) => s.panelOpen)
  const panelFullscreen = useReader((s) => s.panelFullscreen)
  const setPanelFullscreen = useReader((s) => s.setPanelFullscreen)
  const setPanel = useReader((s) => s.setPanel)

  const [fileState, setFileState] = useState<{ docId: string; url: string | null; failed: boolean } | null>(null)
  const [selText, setSelText] = useState<string | null>(null)
  const [comprehension, setComprehension] = useState<Quiz | null>(null)
  const [checkSnoozed, setCheckSnoozed] = useState(false)
  const stayTimer = useRef<number | null>(null)

  // Fullscreen Focus / Distraction-free state
  const [fsTutorOpen, setFsTutorOpen] = useState(false)
  const [fsTheme, setFsTheme] = useState<'ocean' | 'sepia' | 'light'>('ocean')

  const toggleFullscreen = useCallback(async (forced?: boolean) => {
    const next = forced !== undefined ? forced : !reader.distractionFree
    reader.setDistraction(next)
    if (next) {
      setPanel(false)
      setFsTutorOpen(false)
    }
    await setWindowFullscreen(next)
  }, [reader, setPanel])

  // Responsive drawer behavior: compressed by default, expands on big windows.
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1440))
  const bucket = bucketFor(vw)
  const bucketRef = useRef<VwBucket | null>(null)
  const [docNotFound, setDocNotFound] = useState(false)

  // Synchronously derive PDF mode and cached blob URL so the first render never flashes TextView.
  const isPdf = document?.format === 'pdf'
  const cachedFileUrl = document ? (fileUrlCache.get(document.id) ?? null) : null
  const activeFileUrl = cachedFileUrl ?? (fileState && fileState.docId === document?.id ? fileState.url : null)
  const pdfFileFailed = Boolean(isPdf && !activeFileUrl && fileState?.docId === document?.id && fileState.failed)

  // Chat panel sizing. The width is the reader's choice, so it survives
  // re-renders and document changes; only a fullscreen toggle overrides it.
  const PANEL_MIN = 300
  const PANEL_DEFAULT = 410
  // Chat text stops being readable long before the window runs out, so the
  // conversation keeps a comfortable measure and is centred in whatever space
  // the panel has. Full screen therefore widens the surround, not the column.
  const CHAT_MAX_WIDTH = 880
  const [panelWidth, setPanelWidth] = useState(() => {
    try {
      const s = typeof localStorage !== 'undefined' ? localStorage.getItem('deniz_reader_panel_width') : null
      return s ? Number.parseInt(s, 10) : PANEL_DEFAULT
    } catch {
      return PANEL_DEFAULT
    }
  })
  const [panelResizing, setPanelResizing] = useState(false)

  useEffect(() => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('deniz_reader_panel_width', String(panelWidth))
      }
    } catch {}
  }, [panelWidth])

  // Leave enough of the document visible that resizing never hides the text.
  const panelMax = Math.max(PANEL_MIN + 80, Math.min(1100, vw - 420))

  const clampPanelWidth = useCallback((w: number) => Math.min(Math.max(w, PANEL_MIN), panelMax), [panelMax])

  const startPanelResize = useCallback(
    (e: React.PointerEvent) => {
      if (panelFullscreen) return
      e.preventDefault()
      const startX = e.clientX
      const startW = panelWidth
      setPanelResizing(true)
      // Suppress text selection and keep the resize cursor for the whole drag,
      // including when the pointer leaves the handle.
      window.document.body.style.cursor = 'col-resize'
      window.document.body.style.userSelect = 'none'
      const onMove = (ev: PointerEvent) => {
        // Panel is docked right, so dragging left grows it.
        setPanelWidth(clampPanelWidth(startW + (startX - ev.clientX)))
      }
      const onUp = () => {
        setPanelResizing(false)
        window.document.body.style.cursor = ''
        window.document.body.style.userSelect = ''
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [clampPanelWidth, panelFullscreen, panelWidth],
  )

  const onPanelResizeKey = useCallback(
    (e: React.KeyboardEvent) => {
      const step = e.shiftKey ? 64 : 24
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setPanelWidth((w) => clampPanelWidth(w + step))
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        setPanelWidth((w) => clampPanelWidth(w - step))
      }
    },
    [clampPanelWidth],
  )

  const togglePanelFullscreen = useCallback(() => {
    setPanelFullscreen(!panelFullscreen)
  }, [panelFullscreen, setPanelFullscreen])

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (bucketRef.current === bucket) return
    bucketRef.current = bucket
    // Only auto-collapse on small/compact screens so drawers don't block mobile reading.
    // Never force-reopen drawers when the user intentionally closed them.
    if (bucket === 'compact') {
      useReader.getState().setPanel(false)
    }
  }, [bucket])

  useEffect(() => {
    if (!documentId) return
    setDocNotFound(false)
    if (useReader.getState().document?.id !== documentId) {
      useReader.getState().closeDocument()
    }
    void (async () => {
      try {
        const { queryOne } = await import('../lib/db')
        const doc = await queryOne<import('../types').Document>(
          'SELECT * FROM documents WHERE id = ?1',
          [documentId],
        )
        if (doc) {
          // Pre-warm PDF blob URL in parallel with opening document so both finish together
          if (doc.format === 'pdf' && !fileUrlCache.has(doc.id)) {
            void getDocumentFile(doc).then((url) => {
              if (url) {
                fileUrlCache.set(doc.id, url)
                setFileState({ docId: doc.id, url, failed: false })
              }
            }).catch(() => {})
          }
          await useReader.getState().openDocument(doc)
        } else {
          setDocNotFound(true)
        }
      } catch (e) {
        console.error('Failed to open document', e)
        setDocNotFound(true)
      }
    })()
    return () => {
      setComprehension(null)
    }
  }, [documentId])

  // Load the file blob for PDF rendering. The blob URL is cached per document
  // id so it stays stable across document re-renders (a changing URL would
  // remount PdfView and re-parse the whole PDF on every page turn).
  useEffect(() => {
    if (!document) return
    const cached = fileUrlCache.get(document.id)
    if (cached) {
      setFileState({ docId: document.id, url: cached, failed: false })
      return
    }
    if (document.format !== 'pdf') {
      setFileState({ docId: document.id, url: null, failed: false })
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const url = await getDocumentFile(document)
        if (cancelled) return
        if (url) {
          fileUrlCache.set(document.id, url)
          setFileState({ docId: document.id, url, failed: false })
        } else {
          setFileState({ docId: document.id, url: null, failed: true })
        }
      } catch {
        if (!cancelled) {
          setFileState({ docId: document.id, url: null, failed: true })
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [document])

  // Comprehension-check timer driven by meaningful page engagement.
  useEffect(() => {
    const mins = comprehensionMinutes(app.settings.comprehension_check)
    if (mins <= 0 || checkSnoozed || !document) return
    if (stayTimer.current) window.clearTimeout(stayTimer.current)
    stayTimer.current = window.setTimeout(() => {
      void runComprehensionCheck()
    }, mins * 60 * 1000)
    return () => {
      if (stayTimer.current) window.clearTimeout(stayTimer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, checkSnoozed, app.settings.comprehension_check])

  const runComprehensionCheck = useCallback(async () => {
    if (!document || !ai.activeProvider || comprehension) return
    try {
      const { queryAll } = await import('../lib/db')
      // Retrieve current page text to give the AI context on what the user is currently stuck/lingering on
      const currentRows = await queryAll<{ text: string }>(
        'SELECT text FROM document_pages WHERE document_id = ?1 AND page_number = ?2',
        [document.id, currentPage],
      )
      const currentText = currentRows[0]?.text?.trim() || pages[currentPage - 1]?.text?.trim() || selText || ''

      // Retrieve previous pages so the active recall quiz questions are based on what the reader already covered
      const prevStart = Math.max(1, currentPage - 3)
      const prevEnd = currentPage - 1
      let prevPages: { page_number: number; text: string }[] = []

      if (currentPage > 1) {
        prevPages = await queryAll<{ page_number: number; text: string }>(
          'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number ASC',
          [document.id, prevStart, prevEnd],
        )
        // If DB doesn't have them yet, fallback to in-memory pages store
        if (prevPages.length === 0 && pages.length >= prevEnd) {
          for (let p = prevStart; p <= prevEnd; p++) {
            const txt = pages[p - 1]?.text?.trim()
            if (txt) prevPages.push({ page_number: p, text: txt })
          }
        }
      }

      const chunks: string[] = []
      if (currentText) {
        chunks.push(`[CURRENT PAGE ${currentPage} (Reader has been paused here for a while)]:\n${currentText.slice(0, 3000)}`)
      }

      if (prevPages.length > 0) {
        for (const p of prevPages) {
          if (p.text?.trim()) {
            chunks.push(`[PREVIOUS PAGE ${p.page_number} (BASE THE 3 QUIZ QUESTIONS ON THIS CONTENT)]:\n${p.text.trim().slice(0, 4000)}`)
          }
        }
      } else if (currentText) {
        // First page fallback when no earlier pages exist
        chunks.push(`[PAGE 1 (BASE THE 3 QUIZ QUESTIONS ON THIS CONTENT)]:\n${currentText.slice(0, 4000)}`)
      }

      if (chunks.length === 0) return

      const quiz = await generateComprehensionCheck(
        {
          document_id: document.id,
          page_number: currentPage,
          chunks,
          selected_text: selText ?? undefined,
        },
        { provider: ai.activeProvider, providerKind: ai.activeProvider.kind, strategy: 'balanced' },
      )
      if (!quiz) return
      const persisted: Quiz = {
        id: crypto.randomUUID(),
        document_id: document.id,
        title: `Page ${currentPage} Recall Booster`,
        kind: 'comprehension',
        difficulty: 'auto',
        funny_remark: quiz.funny_remark,
        created_at: new Date().toISOString(),
        questions: quiz.questions.map((q, i) => ({
          id: crypto.randomUUID(),
          quiz_id: '',
          question: q.question,
          options: q.options,
          correct_idx: q.correct_idx,
          explanation: q.explanation,
          order_index: i,
        })),
      }
      await persistQuiz(persisted)
      setComprehension(persisted)
    } catch (e) {
      console.error('comprehension check failed', e)
    }
  }, [document, ai.activeProvider, comprehension, currentPage, selText, pages])

  const handleSelect = useCallback((text: string) => {
    setSelText(text)
  }, [])

  const handleAskFromSelection = useCallback((text: string) => {
    if (!document) return
    setSelText(text)
    useReader.getState().askDeniz(text)
    if (distractionFree) {
      setFsTutorOpen(true)
    }
  }, [document, distractionFree])

  const fmt = document?.format ?? 'txt'

  if (docNotFound) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center bg-slate-50 dark:bg-slate-900">
        <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Document not found</h3>
        <p className="max-w-sm text-xs text-slate-500">We couldn't open this document. It may have been removed or moved.</p>
        <Button size="sm" onClick={() => app.setRoute({ name: 'library' })}>Return to Library</Button>
      </div>
    )
  }

  if (!document) return <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Opening document…</div>

  const totalKnownPages = pages.length || document.pages || 0
  const usePdfSurface = isPdf && !pdfFileFailed

  if (distractionFree) {
    const readerEl = (
      <ReaderView
        isPdf={Boolean(usePdfSurface)}
        fileUrl={activeFileUrl}
        title={document.title}
        docFormat={fmt}
        pageNumber={currentPage}
        totalPages={totalKnownPages}
        pageText={pages[currentPage - 1]?.text ?? ''}
        onSelect={handleSelect}
        onAsk={(t) => {
          handleAskFromSelection(t)
          setFsTutorOpen(true)
        }}
        onNavigate={(p) => setPage(p)}
      />
    )

    return (
      <div
        className={clsx(
          'fixed inset-0 z-50 flex h-screen w-screen flex-col overflow-hidden select-text transition-colors duration-200',
          fsTheme === 'sepia' && 'bg-[#fbf7ee] text-[#3c3328] dark:bg-[#191613] dark:text-[#e5dcce]',
          fsTheme === 'light' && 'bg-[#f8fafc] text-slate-900',
          fsTheme === 'ocean' && 'bg-[#06111f] text-slate-100',
        )}
      >
        {/* Subtle Reading Progress Line along the top edge */}
        <div className="fixed top-0 left-0 right-0 h-[2.5px] z-50 bg-slate-500/10">
          <div
            className="h-full bg-teal-600 transition-all duration-300"
            style={{ width: `${totalKnownPages ? (currentPage / totalKnownPages) * 100 : 0}%` }}
          />
        </div>

        {/* Floating Zen Header */}
        <header className="fixed top-3 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200/80 bg-white/92 px-3 py-1.5 shadow-lg shadow-slate-950/10 backdrop-blur-md transition-all dark:border-slate-800/80 dark:bg-[#071322]/92">
          <BackButton className="h-7 w-7 rounded-full" />
          <div className="flex items-center gap-1.5 min-w-0 pr-1">
            <BookOpen size={13} className="shrink-0 text-teal-700 dark:text-teal-300" />
            <span className="max-w-[140px] sm:max-w-[220px] truncate text-[12px] font-semibold tracking-tight">
              {document.title}
            </span>
            <span className="hidden md:inline text-slate-400 text-[11px] truncate max-w-[150px]">
              · p. {currentPage}
            </span>
          </div>

          <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700/80 mx-0.5" />

          {/* AI Tutor drawer toggle */}
          <Button
            variant={fsTutorOpen ? 'primary' : 'ghost'}
            size="icon"
            className="h-7 w-7 rounded-full"
            onClick={() => setFsTutorOpen(!fsTutorOpen)}
            title="Deniz Chat (Ctrl+K)"
            aria-label="Deniz Chat"
          >
            <PanelRight size={13} />
          </Button>

          <div className="h-3.5 w-px bg-slate-200 dark:bg-slate-700/80 mx-0.5" />

          {/* Eye-care Theme toggle */}
          <button
            onClick={() => {
              const next = fsTheme === 'ocean' ? 'sepia' : fsTheme === 'sepia' ? 'light' : 'ocean'
              setFsTheme(next)
            }}
            className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition-colors"
            title="Theme (Ocean / Warm Sepia / Light)"
          >
            {fsTheme === 'ocean' ? (
              <Moon size={12} className="text-teal-600 dark:text-teal-300" />
            ) : fsTheme === 'sepia' ? (
              <Sun size={12} className="text-amber-500" />
            ) : (
              <Sun size={12} className="text-slate-600" />
            )}
            <span className="capitalize hidden sm:inline">{fsTheme}</span>
          </button>

          {/* Exit Fullscreen button */}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void toggleFullscreen(false)}
            className="h-7 rounded-md gap-1 px-2.5 text-[11px] font-medium shadow-sm hover:border-teal-500/60"
            title="Exit Fullscreen Focus (Esc or F)"
          >
            <Minimize2 size={12} />
            <span>Exit</span>
            <kbd className="hidden sm:inline font-mono text-[9px] text-slate-400 ml-0.5">Esc</kbd>
          </Button>
        </header>

        {/* Reading Canvas */}
        {usePdfSurface ? (
          <div className="flex min-h-0 w-full flex-1 flex-col pt-12">
            {readerEl}
          </div>
        ) : (
          <div className="reader-scroll flex min-h-0 flex-1 justify-center overflow-y-auto px-6 pt-16 pb-20">
            <div
              className="w-full min-w-0"
              style={{ maxWidth: Math.max(app.settings.reader_width * 12, 540) }}
            >
              {readerEl}
              <div className="h-16" />
            </div>
          </div>
        )}

        {/* Floating Bottom Page Nav Bar */}
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/92 px-3 py-1 shadow-lg shadow-slate-950/10 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#071322]/92">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage(currentPage - 1)}
            disabled={currentPage <= 1}
            className="h-6 w-6 rounded-full"
            aria-label="Previous page"
          >
            <ChevronLeft size={13} />
          </Button>
          <div className="flex items-center gap-1 px-1 font-mono text-[11.5px] font-medium text-slate-600 dark:text-slate-300">
            <input
              value={currentPage}
              onChange={(e) => {
                const v = parseInt(e.target.value)
                if (!Number.isNaN(v)) setPage(v)
              }}
              className="w-10 rounded border border-slate-200/80 bg-transparent px-1 py-0.5 text-center text-[11px] dark:border-slate-700"
              aria-label="Page number"
            />
            {totalKnownPages > 0 && <span className="text-slate-400">/ {totalKnownPages}</span>}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage(currentPage + 1)}
            disabled={totalKnownPages > 0 && currentPage >= totalKnownPages}
            className="h-6 w-6 rounded-full"
            aria-label="Next page"
          >
            <ChevronRight size={13} />
          </Button>
        </div>

        {/* Fullscreen AI Tutor Overlay Drawer */}
        {fsTutorOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[2px]"
              onClick={() => setFsTutorOpen(false)}
            />
            <aside className="fixed right-0 top-0 bottom-0 z-50 flex w-[380px] max-w-[90vw] flex-col overflow-hidden border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 animate-in slide-in-from-right duration-200">
              <TutorPanel onClose={() => setFsTutorOpen(false)} />
            </aside>
          </>
        )}
        <AskDenizFloatingButton onAsk={handleAskFromSelection} />
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col bg-slate-100 dark:bg-slate-950">
      {/* Compressed toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-2.5 dark:border-slate-800 dark:bg-slate-900">
        <BackButton className="h-7 w-7" />

        <div className="flex min-w-0 items-center gap-2 px-1">
          <BookOpen size={12} className="shrink-0 text-slate-400" />
          <span className="truncate text-[13px] font-medium">{document.title}</span>
        </div>

        <div id="study-reader-tools" className="ml-2 flex min-w-0 max-w-[min(62vw,760px)] items-center overflow-x-auto" />

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void toggleFullscreen(true)}
            title="Fullscreen Focus Mode (F)"
            aria-label="Fullscreen Focus Mode"
            className="text-slate-600 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300"
          >
            <Maximize2 size={14} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void runComprehensionCheck()}
            title={`Wake-up Quiz (Page ${currentPage})`}
            aria-label={`Wake-up Quiz for page ${currentPage}`}
            className="text-amber-500 hover:text-amber-600 dark:text-amber-400 dark:hover:text-amber-300"
          >
            <Zap size={14} />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => app.setRoute({ name: 'quizzes', documentId: document.id })} title="Quick quiz">
            <ListChecks size={14} />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => app.setRoute({ name: 'projects', documentId: document.id })}
            title="Engineer Mode — Build a Capstone Project from this book"
            aria-label="Engineer Mode Capstone Project"
            className="text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
          >
            <Terminal size={14} />
          </Button>
          <Button
            variant={panelOpen ? 'primary' : 'ghost'}
            size="icon"
            onClick={() => setPanel(!panelOpen)}
            title="Deniz Chat (Ctrl+K)"
          >
            <PanelRight size={14} />
          </Button>
        </div>
      </div>

      {/* Reading area: full width; tutor panel docks beside */}
      <div className="relative flex min-h-0 flex-1 items-stretch overflow-hidden">
        <main className="relative flex min-w-0 flex-1 basis-0 flex-col overflow-hidden bg-slate-50 transition-[width] duration-200 ease-out dark:bg-slate-950">
          {/* Document area */}
          {usePdfSurface ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ReaderView
                  isPdf={true}
                  fileUrl={activeFileUrl}
                  title={document.title}
                  docFormat={fmt}
                  pageNumber={currentPage}
                  totalPages={totalKnownPages}
                  pageText={pages[currentPage - 1]?.text ?? ''}
                  onSelect={handleSelect}
                  onAsk={(t) => handleAskFromSelection(t)}
                  onNavigate={(p) => setPage(p)}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="reader-scroll flex flex-1 justify-center overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-7">
                <div
                  className="w-full min-w-0"
                  style={{ maxWidth: Math.max(app.settings.reader_width * 12, 420) }}
                >
                  <ReaderView
                    isPdf={false}
                    fileUrl={activeFileUrl}
                    title={document.title}
                    docFormat={fmt}
                    pageNumber={currentPage}
                    totalPages={totalKnownPages}
                    pageText={pages[currentPage - 1]?.text ?? ''}
                    onSelect={handleSelect}
                    onAsk={(t) => handleAskFromSelection(t)}
                    onNavigate={(p) => setPage(p)}
                  />
                  <div className="h-12" />
                </div>
              </div>

              {/* Page navigation */}
              <div className="flex h-10 shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
                <span className="text-[11px] text-slate-400">
                  {document.title} · read {formatDuration(reader.lastPageStay)}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => setPage(currentPage - 1)}
                    disabled={currentPage <= 1}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                    aria-label="Previous page"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <div className="flex items-center gap-1 font-mono text-[12px]">
                    <input
                      value={currentPage}
                      onChange={(e) => {
                        const v = parseInt(e.target.value)
                        if (!Number.isNaN(v)) setPage(v)
                      }}
                      className="w-12 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-center text-[12px] dark:border-slate-600 dark:bg-slate-800"
                      aria-label="Current page"
                    />
                    {totalKnownPages > 0 && <span className="text-slate-400">/ {totalKnownPages}</span>}
                  </div>
                  <button
                    onClick={() => setPage(currentPage + 1)}
                    disabled={totalKnownPages > 0 && currentPage >= totalKnownPages}
                    className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                    aria-label="Next page"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              </div>
            </>
          )}
        </main>

        {/* Tutor panel: docks beside the document so resizing stays honest, and
            can be thrown full screen when the reader wants the whole window. */}
        <aside
          className={clsx(
            // position must not be shared between branches: Tailwind emits
            // .relative after .fixed, so a stray 'relative' would beat the
            // full-screen positioning and leave the panel docked.
            panelFullscreen
              ? 'fixed inset-0 z-50 flex h-full w-full flex-col overflow-hidden bg-white dark:bg-slate-900'
              : clsx(
                  'relative z-20 flex h-full shrink-0 flex-col overflow-hidden bg-white dark:bg-slate-900',
                  'border-l border-slate-200/90 shadow-[-8px_0_30px_rgba(15,23,42,0.10)] dark:border-slate-800/90 dark:shadow-[-8px_0_30px_rgba(15,23,42,0.26)]',
                  panelResizing ? 'transition-none' : 'transition-[width,transform,opacity] duration-200 ease-out',
                  panelOpen
                    ? 'translate-x-0 opacity-100 pointer-events-auto'
                    : 'w-0 min-w-0 translate-x-2 opacity-0 pointer-events-none border-l-0',
                ),
          )}
          style={panelOpen && !panelFullscreen ? { width: panelWidth } : undefined}
          aria-hidden={!panelOpen}
        >
          {!panelFullscreen && panelOpen && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Resize chat panel"
              aria-valuenow={panelWidth}
              aria-valuemin={PANEL_MIN}
              aria-valuemax={panelMax}
              tabIndex={0}
              onPointerDown={startPanelResize}
              onKeyDown={onPanelResizeKey}
              onDoubleClick={() => setPanelWidth(clampPanelWidth(PANEL_DEFAULT))}
              title="Drag to resize · double-click to reset"
              className="absolute inset-y-0 left-0 z-30 w-1.5 cursor-col-resize bg-transparent transition-colors hover:bg-teal-500/50 focus-visible:bg-teal-500/60 focus-visible:outline-none"
            />
          )}
          <div
            className={clsx(
              'flex h-full min-h-0 w-full min-w-0',
              panelFullscreen && 'justify-center bg-slate-100 dark:bg-slate-950',
            )}
          >
            <div
              className={clsx(
                'flex h-full min-w-0 w-full flex-col',
                panelFullscreen && 'bg-white dark:bg-slate-900 shadow-[0_0_0_1px_rgba(15,23,42,0.06)]',
              )}
              style={{ maxWidth: CHAT_MAX_WIDTH }}
            >
              <TutorPanel
                onClose={() => setPanel(false)}
                onToggleFullscreen={togglePanelFullscreen}
                isFullscreen={panelFullscreen}
              />
            </div>
          </div>
        </aside>
      </div>

      {comprehension && (
        <ComprehensionCheck
          questionData={comprehension}
          documentId={document.id}
          pageNumber={currentPage}
          onDismiss={() => setComprehension(null)}
          onPostpone={() => {
            setComprehension(null)
            setCheckSnoozed(true)
          }}
          onAnswered={() => setComprehension(null)}
        />
      )}

      <AskDenizFloatingButton onAsk={handleAskFromSelection} />
    </div>
  )
}

function ReaderView({
  isPdf,
  fileUrl,
  title: _title,
  docFormat,
  pageNumber,
  totalPages,
  pageText,
  onSelect,
  onAsk,
  onNavigate,
}: {
  isPdf: boolean
  fileUrl: string | null
  title: string
  docFormat: string
  pageNumber: number
  totalPages: number
  pageText: string
  onSelect: (text: string) => void
  onAsk: (text: string) => void
  onNavigate: (page: number) => void
}) {
  if (isPdf) {
    if (!fileUrl) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-slate-100/80 text-xs text-slate-400 dark:bg-slate-950">
          Loading PDF…
        </div>
      )
    }
    return (
      <PdfView
        file={fileUrl}
        pageNumber={pageNumber}
        totalPages={totalPages}
        onSelect={onSelect}
        onNavigate={onNavigate}
      />
    )
  }
  return (
    <div className="relative">
      <div className="mb-4 flex items-center gap-2 text-[11px] tracking-wide text-slate-400">
        <FileText size={12} />
        {docFormat.toUpperCase()} · page {pageNumber}
      </div>
      <TextView text={pageText} onSelect={onSelect} onAsk={onAsk} />
    </div>
  )
}

function comprehensionMinutes(setting: string): number {
  switch (setting) {
    case '3min':
      return 3
    case '5min':
      return 5
    case '10min':
      return 10
    case 'custom':
      return useApp.getState().settings.comprehension_custom_minutes || 5
    default:
      return 0
  }
}
