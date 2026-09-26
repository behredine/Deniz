// Study page (spec §11, §31): the document reader with outline,
// selectable content, AI tutor side panel, and comprehension checks.
// Outline + tutor panel are overlay drawers so the reading area keeps
// full width; they auto-collapse on small windows and expand on wide ones.

import { useCallback, useEffect, useRef, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useReader } from '../stores/useReader'
import type { Quiz } from '../types'
import { retrieveContext } from '../lib/retrieval'
import { generateComprehensionCheck } from '../lib/ai'
import { useAI } from '../stores/useAI'
import { persistQuiz } from '../lib/learning'
import { Button } from '../components/ui/button'
import { Outline } from '../components/reader/Outline'
import { PdfView } from '../components/reader/PdfView'
import { TextView } from '../components/reader/TextView'
import { ComprehensionCheck } from '../components/reader/ComprehensionCheck'
import { TutorPanel } from '../components/ai/TutorPanel'
import { getDocumentFile } from '../lib/readerFile'
import {
  BookOpen, Brain, ChevronLeft, ChevronRight, FileText, ListChecks,
  Maximize2, Minimize2, PanelRight, X,
} from 'lucide-react'
import { clsx } from 'clsx'
import { formatDuration } from '../lib/platform'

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
  const { document, pages, currentPage, setPage, setDistraction, distractionFree } = reader

  const [fileUrl, setFileUrl] = useState<string | null>(null)
  const [selText, setSelText] = useState<string | null>(null)
  const [comprehension, setComprehension] = useState<Quiz | null>(null)
  const [checkSnoozed, setCheckSnoozed] = useState(false)
  const stayTimer = useRef<number | null>(null)

  // Responsive drawer behavior: compressed by default, expands on big windows.
  const [vw, setVw] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 1440))
  const bucket = bucketFor(vw)
  const bucketRef = useRef<VwBucket | null>(null)
  const [isPdf, setIsPdf] = useState(false)

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (bucketRef.current === bucket) return
    bucketRef.current = bucket
    // Apply readable defaults; the toolbar buttons override these any time.
    useReader.getState().setOutline(bucket !== 'compact')
    useReader.getState().setPanel(bucket === 'wide')
  }, [bucket])

  useEffect(() => {
    if (!documentId) return
    void (async () => {
      try {
        const { queryOne } = await import('../lib/db')
        const doc = await queryOne<import('../types').Document>(
          'SELECT * FROM documents WHERE id = ?1',
          [documentId],
        )
        if (doc) await useReader.getState().openDocument(doc)
      } catch (e) {
        console.error('Failed to open document', e)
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
    setIsPdf(document.format === 'pdf')
    const cached = fileUrlCache.get(document.id)
    if (cached) {
      setFileUrl(cached)
      return
    }
    void (async () => {
      try {
        const url = await getDocumentFile(document)
        if (url) fileUrlCache.set(document.id, url)
        setFileUrl(url)
      } catch {
        setFileUrl(null)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      const ctx = await retrieveContext({
        documentId: document.id,
        pageNumber: currentPage,
        maxChunks: 2,
      })
      const quiz = await generateComprehensionCheck(
        {
          document_id: document.id,
          page_number: currentPage,
          chunks: ctx.chunks.slice(0, 2),
          selected_text: selText ?? undefined,
        },
        { provider: ai.activeProvider, providerKind: ai.activeProvider.kind, strategy: 'balanced' },
      )
      if (!quiz) return
      const persisted: Quiz = {
        id: crypto.randomUUID(),
        document_id: document.id,
        title: `Page ${currentPage} check`,
        kind: 'comprehension',
        difficulty: 'auto',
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
  }, [document, ai.activeProvider, comprehension, currentPage, selText])

  const handleSelect = useCallback((text: string) => {
    setSelText(text)
    reader.setPanel(true)
  }, [reader])

  const handleAskFromSelection = (text: string) => {
    if (!document || !ai.activeProvider) return
    setSelText(text)
  }

  const fmt = document?.format ?? 'txt'
  const compact = bucket === 'compact'

  if (!document) return <div className="flex flex-1 items-center justify-center text-sm text-slate-400">Opening document…</div>

  if (distractionFree) {
    const readerEl = (
      <ReaderView
        isPdf={isPdf}
        fileUrl={fileUrl}
        docFormat={fmt}
        pageNumber={currentPage}
        totalPages={pages.length}
        pageText={pages[currentPage - 1]?.text ?? ''}
        onSelect={handleSelect}
        onAsk={(t) => handleAskFromSelection(t)}
        onNavigate={(p) => setPage(p)}
      />
    )
    return (
      <div className="flex h-full w-full flex-col items-center bg-slate-50 dark:bg-slate-900">
        <div className="flex w-full items-center justify-between px-6 py-3 text-[12px] text-slate-400">
          <span>
            {document.title} · {currentPage}
          </span>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" onClick={() => setDistraction(false)} title="Exit focus mode (Esc)">
              <Minimize2 size={15} />
            </Button>
          </div>
        </div>
        {isPdf && fileUrl ? (
          <div className="flex min-h-0 w-full flex-1 flex-col">{readerEl}</div>
        ) : (
          <>
            <div className="flex max-w-[68ch] flex-1 flex-col items-center gap-6 overflow-y-auto px-8 py-4">
              {readerEl}
            </div>
            <div className="flex items-center gap-2 pb-5 text-[11px] text-slate-400">
              <Button variant="ghost" size="icon" onClick={() => setPage(currentPage - 1)} aria-label="Previous page">
                <ChevronLeft size={15} />
              </Button>
              <span>
                {currentPage} / {pages.length}
              </span>
              <Button variant="ghost" size="icon" onClick={() => setPage(currentPage + 1)} aria-label="Next page">
                <ChevronRight size={15} />
              </Button>
              <Button variant="ghost" size="icon" onClick={() => app.setRoute({ name: 'map', documentId: document.id })}>
                <Brain size={14} />
              </Button>
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="flex h-full w-full flex-col bg-slate-100 dark:bg-slate-950">
      {/* Compressed toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-slate-200 bg-white px-2.5 dark:border-slate-800 dark:bg-slate-900">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => reader.setOutline(!reader.outlineOpen)}
          title="Toggle outline"
          className={clsx(reader.outlineOpen && 'text-sky-600 dark:text-sky-400')}
        >
          <ListChecks size={14} />
        </Button>

        <div className="flex min-w-0 items-center gap-2 px-1">
          <BookOpen size={12} className="shrink-0 text-slate-400" />
          <span className="truncate text-[13px] font-medium">{document.title}</span>
          <span className="hidden truncate text-[11px] text-slate-400 sm:inline">
            · {reader.sections.find((s) => s.id === reader.currentSectionId)?.title ?? ''}
          </span>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant={distractionFree ? 'primary' : 'ghost'}
            size="icon"
            onClick={() => setDistraction(!distractionFree)}
            title="Focus mode"
          >
            {distractionFree ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </Button>
          <Button variant="ghost" size="icon" onClick={() => app.setRoute({ name: 'quizzes', documentId: document.id })} title="Quick quiz">
            <ListChecks size={14} />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => app.setRoute({ name: 'map', documentId: document.id })} title="Knowledge map (Ctrl+Shift+M)">
            <Brain size={14} />
          </Button>
          <Button
            variant={reader.panelOpen ? 'primary' : 'ghost'}
            size="icon"
            onClick={() => reader.setPanel(!reader.panelOpen)}
            title="AI tutor (Ctrl+K)"
          >
            <PanelRight size={14} />
          </Button>
        </div>
      </div>

      {/* Reading area: full width; outline/tutor overlay on top */}
      <div className="relative flex min-h-0 flex-1">
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-950">
          {/* Document area */}
          {isPdf && fileUrl ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1">
                <ReaderView
                  isPdf={isPdf}
                  fileUrl={fileUrl}
                  docFormat={fmt}
                  pageNumber={currentPage}
                  totalPages={pages.length}
                  pageText={pages[currentPage - 1]?.text ?? ''}
                  onSelect={handleSelect}
                  onAsk={(t) => handleAskFromSelection(t)}
                  onNavigate={(p) => setPage(p)}
                />
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-1 justify-center overflow-y-auto overscroll-contain px-5 py-5 sm:px-8 sm:py-7">
                <div
                  className="w-full min-w-0"
                  style={{ maxWidth: Math.max(app.settings.reader_width * 12, 420) }}
                >
                  <ReaderView
                    isPdf={isPdf}
                    fileUrl={fileUrl}
                    docFormat={fmt}
                    pageNumber={currentPage}
                    totalPages={pages.length}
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
                    <span className="text-slate-400">/ {pages.length}</span>
                  </div>
                  <button
                    onClick={() => setPage(currentPage + 1)}
                    disabled={currentPage >= pages.length}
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

        {/* Backdrop for drawers on small windows */}
        {(compact && (reader.outlineOpen || reader.panelOpen)) && (
          <div
            className="absolute inset-0 z-20 bg-slate-900/30 backdrop-blur-[2px]"
            onClick={() => {
              reader.setOutline(false)
              reader.setPanel(false)
            }}
          />
        )}

        {/* Outline drawer */}
        <aside
          className={clsx(
            'absolute bottom-0 left-0 top-0 z-30 flex w-60 max-w-[80vw] flex-col overflow-hidden border-r border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900',
            reader.outlineOpen ? 'translate-x-0' : '-translate-x-full',
          )}
          aria-hidden={!reader.outlineOpen}
        >
          <div className="flex h-10 shrink-0 items-center justify-between border-b border-slate-100 px-3 dark:border-slate-800">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Outline</span>
            <Button variant="ghost" size="icon" onClick={() => reader.setOutline(false)} title="Close outline">
              <X size={14} />
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <Outline
              documentId={document.id}
              currentSectionId={reader.currentSectionId}
              onNavigate={reader.gotoSection}
            />
          </div>
        </aside>

        {/* Tutor panel drawer */}
        <aside
          className={clsx(
            'absolute bottom-0 right-0 top-0 z-30 flex w-[360px] max-w-[88vw] flex-col overflow-hidden border-l border-slate-200 bg-white shadow-xl transition-transform duration-200 dark:border-slate-800 dark:bg-slate-900',
            reader.panelOpen ? 'translate-x-0' : 'translate-x-full',
          )}
          aria-hidden={!reader.panelOpen}
        >
          <TutorPanel onClose={() => reader.setPanel(false)} />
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
    </div>
  )
}

function ReaderView({
  isPdf,
  fileUrl,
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
  docFormat: string
  pageNumber: number
  totalPages: number
  pageText: string
  onSelect: (text: string) => void
  onAsk: (text: string) => void
  onNavigate: (page: number) => void
}) {
  if (isPdf && fileUrl) {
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