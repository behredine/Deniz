// Smart Contents (spec §14, §31): the book's own table of contents, enriched
// by AI. Entries, their order and their page ranges always come from the
// document — the AI only writes explanations and answers questions. When a
// document has no real contents, structure is detected from its headings.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useAI } from '../stores/useAI'
import { useLibrary } from '../stores/useLibrary'
import { exec, queryAll } from '../lib/db'
import { PageHeader } from '../components/layout/AppShell'
import { Button } from '../components/ui/button'
import { clsx } from 'clsx'
import {
  BookOpen, Brain, ChevronRight, Layers, ListChecks, Loader2, MessageCircle,
  Search, Send, Sparkles, RefreshCw, X,
} from 'lucide-react'
import {
  askAboutEntry, buildTocTree, chapterSubtopics, enrichChapter, flattenToc,
  generateTocFromKnowledge, getTocSource, isChapterNode, loadExplanations,
  BookNotRecognisedError, NoProviderError, saveChapterEnrichment,
  type EnrichmentPayload, type NodeAnswer, type TocEntryNode, type TocSource,
} from '../lib/ai/smartToc'
import { isDefaultAIProvider } from '../lib/ai/omniroute'
import { detectDocumentChapters } from '../lib/ai/chapterDetection'
import { rebuildContentsFromFile } from '../lib/tocRebuild'
import type { Document, DocumentSection } from '../types'

interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
  citations?: NodeAnswer['citations']
}

export function SmartContentsPage({ documentId: initialDocId }: { documentId?: string }) {
  const setRoute = useApp((state) => state.setRoute)
  const ai = useAI()
  const library = useLibrary()
  const [selectedDocId, setSelectedDocId] = useState(initialDocId || '')
  const documentId = initialDocId || selectedDocId || library.documents[0]?.id || ''

  const [doc, setDoc] = useState<Document | null>(null)
  const [tree, setTree] = useState<TocEntryNode[]>([])
  const [notes, setNotes] = useState<Map<string, EnrichmentPayload>>(new Map())
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [busyChapter, setBusyChapter] = useState<string | null>(null)
  const [bulkStage, setBulkStage] = useState('')
  const bulkCancelled = useRef(false)
  const [detecting, setDetecting] = useState(false)
  const [rebuilding, setRebuilding] = useState(false)
  const [askingAi, setAskingAi] = useState(false)
  const [tocSource, setTocSource] = useState<TocSource>('none')

  const [openNodeId, setOpenNodeId] = useState<string | null>(null)
  const [chat, setChat] = useState<ChatTurn[]>([])
  const [chatInput, setChatInput] = useState('')
  const [chatBusy, setChatBusy] = useState(false)
  const chatEndRef = useRef<HTMLDivElement>(null)

  const hasAI =
    !!ai.activeProvider?.enabled &&
    (isDefaultAIProvider(ai.activeProvider) || !!ai.activeProvider.api_key)

  const load = useCallback(async () => {
    if (!documentId) {
      setTree([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [docs, sections, explanations, source] = await Promise.all([
        queryAll<Document>('SELECT * FROM documents WHERE id = ?1', [documentId]),
        queryAll<DocumentSection>(
          'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
          [documentId],
        ),
        loadExplanations(documentId),
        getTocSource(documentId),
      ])
      setDoc(docs[0] ?? null)
      setTree(buildTocTree(sections))
      setNotes(explanations)
      setTocSource(source)
      setCollapsed(new Set())
      setOpenNodeId(null)
      setChat([])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load this document.')
    } finally {
      setLoading(false)
    }
  }, [documentId])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat])

  const rows = useMemo(() => flattenToc(tree), [tree])

  const chapters = useMemo(() => tree.filter((node) => isChapterNode(node)), [tree])

  const enrichedCount = useMemo(
    () => rows.filter(({ node }) => notes.get(node.id)?.summary).length,
    [rows, notes],
  )

  const visibleRows = useMemo(() => {
    const value = query.trim().toLowerCase()
    if (!value) return rows
    const keep = new Set<string>()
    for (const { node } of rows) {
      const note = notes.get(node.id)
      const haystack = `${node.title} ${note?.summary ?? ''} ${note?.key_points.join(' ') ?? ''}`.toLowerCase()
      if (!haystack.includes(value)) continue
      keep.add(node.id)
      // Keep ancestors so a matched subtopic stays visible under its chapter.
      let parent = node.parentId
      while (parent) {
        keep.add(parent)
        parent = rows.find((row) => row.node.id === parent)?.node.parentId ?? null
      }
    }
    return rows.filter(({ node }) => keep.has(node.id))
  }, [rows, notes, query])

  const toggle = (id: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openEntry = (node: TocEntryNode) => {
    if (openNodeId === node.id) {
      setOpenNodeId(null)
      setChat([])
      return
    }
    setOpenNodeId(node.id)
    setChat([])
  }

  const enrich = async (chapter: TocEntryNode) => {
    if (!hasAI || busyChapter) return
    const subtopics = chapterSubtopics(chapter)
    setBusyChapter(chapter.id)
    setError(null)
    try {
      const result = await enrichChapter({
        documentId,
        chapter,
        subtopics,
        documentTitle: doc?.title ?? '',
      })
      await saveChapterEnrichment({
        documentId,
        chapter,
        summary: result.summary,
        subtopics: result.subtopics,
      })
      setNotes(await loadExplanations(documentId))
      setCollapsed((previous) => {
        const next = new Set(previous)
        next.delete(chapter.id)
        return next
      })
    } catch (err) {
      setError(
        err instanceof NoProviderError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Enrichment failed.',
      )
    } finally {
      setBusyChapter(null)
    }
  }

  const enrichAll = async () => {
    if (!hasAI || chapters.length === 0) return
    bulkCancelled.current = false
    setError(null)
    for (let index = 0; index < chapters.length; index++) {
      if (bulkCancelled.current) break
      const chapter = chapters[index]
      setBulkStage(`Enriching ${index + 1} of ${chapters.length}: ${chapter.title}`)
      setBusyChapter(chapter.id)
      try {
        const result = await enrichChapter({
          documentId,
          chapter,
          subtopics: chapterSubtopics(chapter),
          documentTitle: doc?.title ?? '',
        })
        await saveChapterEnrichment({
          documentId,
          chapter,
          summary: result.summary,
          subtopics: result.subtopics,
        })
        setNotes(await loadExplanations(documentId))
      } catch (err) {
        // One bad chapter should not abandon the rest of the book.
        setError(err instanceof Error ? err.message : `Could not enrich "${chapter.title}".`)
      }
    }
    setBusyChapter(null)
    setBulkStage('')
  }

  const detectStructure = async () => {
    if (!documentId) return
    setDetecting(true)
    setError(null)
    try {
      await detectDocumentChapters(documentId)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not detect the structure.')
    } finally {
      setDetecting(false)
    }
  }

  const askAiForContents = async () => {
    if (!doc || !hasAI || askingAi) return
    setAskingAi(true)
    setError(null)
    try {
      // The opening pages identify the edition, which is often enough to tell a
      // particular book from another with the same name.
      const opening = await queryAll<{ text: string }>(
        'SELECT text FROM document_pages WHERE document_id = ?1 ORDER BY page_number LIMIT 2',
        [documentId],
      )
      const result = await generateTocFromKnowledge({
        documentId,
        title: doc.title,
        author: doc.author,
        openingExcerpt: opening.map((row) => row.text).join('\n'),
      })
      await load()
      if (result.chapters === 0) {
        setError(`The AI could not produce contents for "${doc.title}".`)
      }
    } catch (err) {
      setError(
        err instanceof BookNotRecognisedError || err instanceof NoProviderError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not get the table of contents.',
      )
    } finally {
      setAskingAi(false)
    }
  }

  const rebuildFromBook = async () => {
    if (!documentId || rebuilding) return
    setRebuilding(true)
    setError(null)
    try {
      const result = await rebuildContentsFromFile(documentId)
      await load()
      if (result.sections === 0) {
        setError(
          'This file has no table of contents and no headings Deniz can recognise. Re-importing will not help; the book needs a contents page or heading styles.',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rebuild the contents.')
    } finally {
      setRebuilding(false)
    }
  }

  const ask = async () => {
    const question = chatInput.trim()
    if (!question || !openNodeId || chatBusy || !hasAI) return
    const node = rows.find((row) => row.node.id === openNodeId)?.node
    if (!node) return

    const history = chat.map((turn) => ({ role: turn.role, text: turn.text }))
    setChatInput('')
    setChat((previous) => [...previous, { role: 'user', text: question }])
    setChatBusy(true)
    try {
      const answer = await askAboutEntry({ documentId, node, question, history })
      setChat((previous) => [...previous, { role: 'assistant', ...answer }])
    } catch (err) {
      setChat((previous) => [
        ...previous,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to answer from this entry.',
          citations: [],
        },
      ])
    } finally {
      setChatBusy(false)
    }
  }

  const goToPage = async (page?: number) => {
    if (!page || !documentId) return
    await exec('UPDATE documents SET last_page = ?1 WHERE id = ?2', [page, documentId])
    setRoute({ name: 'study', documentId })
  }

  const openNode = openNodeId ? rows.find((row) => row.node.id === openNodeId)?.node ?? null : null
  const totalEntries = rows.length

  return (
    <div className="flex h-full w-full flex-col bg-slate-50 dark:bg-slate-950">
      <PageHeader
        title="Smart Contents"
        subtitle={
          doc
            ? `${doc.title} · ${chapters.length} chapters · ${enrichedCount}/${totalEntries} explained`
            : 'Select a document'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {library.documents.length > 1 && (
              <select
                value={documentId}
                onChange={(event) => setSelectedDocId(event.target.value)}
                className="h-8 max-w-[180px] truncate rounded-md border border-slate-200 bg-white px-2.5 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                {library.documents.map((item) => (
                  <option key={item.id} value={item.id}>{item.title}</option>
                ))}
              </select>
            )}
            <span className="hidden items-center gap-1.5 text-[11px] text-slate-500 sm:flex">
              <span className={clsx('h-1.5 w-1.5 rounded-full', hasAI ? 'bg-teal-600' : 'bg-slate-400')} />
              {hasAI ? 'AI ready' : 'Offline'}
            </span>
            {chapters.length > 0 && (
              <>
                {bulkStage ? (
                  <Button variant="secondary" size="sm" onClick={() => { bulkCancelled.current = true }}>
                    <X size={13} /> Stop
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => void enrichAll()}
                    disabled={!hasAI || !!busyChapter}
                    title={!hasAI ? 'Configure an AI provider to enrich' : 'Explain every chapter, one request each'}
                  >
                    {bulkStage ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    <span className="hidden md:inline">{bulkStage ? bulkStage : 'Enrich all'}</span>
                    <span className="md:hidden">{bulkStage ? 'Stop' : 'Enrich'}</span>
                  </Button>
                )}
              </>
            )}
            {documentId && (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void rebuildFromBook()}
                  disabled={rebuilding}
                  title="Re-read the file and replace these entries with the book's own chapters and subtopics"
                >
                  {rebuilding ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                  <span className="hidden lg:inline">{rebuilding ? 'Rebuilding…' : 'Rebuild from book'}</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void goToPage(doc?.last_page ?? 1)}>
                  <BookOpen size={13} />
                  <span className="hidden md:inline">Open reader</span>
                </Button>
              </>
            )}
          </div>
        }
      />

      <div className="flex h-10 shrink-0 items-center justify-between gap-3 border-y border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-500">
          <Layers size={13} />
          <span>
            {totalEntries === 0
              ? 'No contents yet'
              : tocSource === 'ai'
                ? 'From the AI’s knowledge of this book'
                : 'From the book'}
          </span>
          {totalEntries > 0 && (
            <>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <button
                onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(chapters.map((c) => c.id)))}
                className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
              >
                {collapsed.size ? 'Expand all' : 'Collapse all'}
              </button>
            </>
          )}
        </div>
        <div className="relative hidden sm:block">
          <Search size={12} className="absolute left-2.5 top-2.5 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search contents"
            className="h-7 w-48 rounded-md border border-slate-200 bg-slate-50 pl-7 pr-2 text-xs focus:border-teal-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 border-b border-rose-200 bg-rose-50 px-4 py-2 text-[12px] text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <span className="flex-1">{error}</span>
          <button onClick={() => setError(null)} aria-label="Dismiss"><X size={13} /></button>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin" /> Reading contents…
            </div>
          ) : totalEntries === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <Brain size={28} className="text-slate-400" />
              <h3 className="text-sm font-semibold">
                {hasAI ? 'No contents yet' : 'No contents, and no AI available'}
              </h3>
              {hasAI ? (
                <>
                  <p className="max-w-md text-xs text-slate-500">
                    This file has no table of contents and no headings Deniz can read. Ask the AI to
                    supply the contents of{' '}
                    <span className="font-medium text-slate-700 dark:text-slate-300">{doc?.title}</span>{' '}
                    from its own knowledge of the book — one request.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button variant="primary" size="sm" onClick={() => void askAiForContents()} disabled={askingAi}>
                      {askingAi ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                      {askingAi ? 'Asking the AI…' : 'Ask AI for the contents'}
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => void rebuildFromBook()} disabled={rebuilding}>
                      {rebuilding ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                      Rebuild from book
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void detectStructure()} disabled={detecting}>
                      {detecting ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
                      Detect from text
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <p className="max-w-md text-xs text-slate-500">
                    This file has no table of contents and no headings Deniz can read, so there is
                    nothing to show. Add an AI provider in Settings and Deniz can ask for the book's
                    contents directly.
                  </p>
                  <Button variant="secondary" size="sm" onClick={() => void rebuildFromBook()} disabled={rebuilding}>
                    {rebuilding ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    Try rebuilding from the file
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setRoute({ name: 'settings' })}>
                    Open Settings
                  </Button>
                </>
              )}
            </div>
          ) : (
            <ol className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {visibleRows.map(({ node, depth }) => {
                const note = notes.get(node.id)
                const isChapter = depth === 0
                const isOpen = openNodeId === node.id
                const isBusy = busyChapter === node.id
                const hasChildren = node.children.length > 0
                const isCollapsed = collapsed.has(node.id)
                return (
                  <li key={node.id} className={clsx(isOpen && 'bg-teal-50/40 dark:bg-teal-950/20')}>
                    <div
                      className="flex items-start gap-2 px-4 py-2.5"
                      style={{ paddingLeft: 16 + depth * 22 }}
                    >
                      <button
                        onClick={() => hasChildren && toggle(node.id)}
                        className={clsx(
                          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition-transform',
                          hasChildren ? 'hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800' : 'opacity-0',
                        )}
                        aria-label={isCollapsed ? 'Expand' : 'Collapse'}
                        aria-expanded={!isCollapsed}
                      >
                        <ChevronRight size={14} className={clsx(!isCollapsed && 'rotate-90')} />
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span
                            className={clsx(
                              'min-w-0 truncate',
                              isChapter ? 'text-[14px] font-semibold' : 'text-[13px] font-medium text-slate-700 dark:text-slate-300',
                            )}
                          >
                            {node.title}
                          </span>
                          {node.startPage && (
                            <span className="shrink-0 font-mono text-[10px] text-slate-400">
                              p. {node.startPage}
                            </span>
                          )}
                          {note?.summary && (
                            <span className="shrink-0 rounded-full bg-teal-100 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-teal-700 dark:bg-teal-900/50 dark:text-teal-300">
                              Explained
                            </span>
                          )}
                        </div>

                        {note?.summary ? (
                          <p className="mt-1 text-[12.5px] leading-relaxed text-slate-600 dark:text-slate-400">
                            {note.summary}
                          </p>
                        ) : (
                          !isChapter && (
                            <p className="mt-1 text-[12px] text-slate-400 italic">
                              Not explained yet — use Enrich on its chapter.
                            </p>
                          )
                        )}

                        {note?.key_points.length ? (
                          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                            {note.key_points.map((point) => (
                              <li key={point} className="flex gap-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                                <span className="text-teal-600">•</span>
                                {point}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {isOpen && (
                          <div className="mt-2.5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
                            <div className="max-h-56 space-y-2.5 overflow-y-auto">
                              {chat.length === 0 && (
                                <p className="text-[12px] text-slate-500">
                                  Ask anything about this entry. Answers come only from this entry's own pages.
                                </p>
                              )}
                              {chat.map((turn, index) => (
                                <div key={index} className="text-[12.5px]">
                                  <div className="font-semibold text-slate-500">
                                    {turn.role === 'user' ? 'You' : 'Tutor'}
                                  </div>
                                  <p className="mt-0.5 whitespace-pre-wrap leading-relaxed text-slate-700 dark:text-slate-300">
                                    {turn.text}
                                  </p>
                                  {turn.citations && turn.citations.length > 0 && (
                                    <div className="mt-1 flex flex-wrap gap-1">
                                      {turn.citations.slice(0, 8).map((citation) => (
                                        <button
                                          key={citation.page}
                                          onClick={() => void goToPage(citation.page)}
                                          className="rounded border border-slate-200 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 hover:border-teal-400 hover:text-teal-700 dark:border-slate-700"
                                          title={citation.excerpt}
                                        >
                                          p. {citation.page}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ))}
                              {chatBusy && (
                                <div className="flex items-center gap-1.5 text-[12px] text-slate-500">
                                  <Loader2 size={12} className="animate-spin" /> Thinking…
                                </div>
                              )}
                              <div ref={chatEndRef} />
                            </div>
                            <div className="mt-2.5 flex items-center gap-2">
                              <input
                                value={chatInput}
                                onChange={(event) => setChatInput(event.target.value)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' && !event.shiftKey) {
                                    event.preventDefault()
                                    void ask()
                                  }
                                }}
                                placeholder="Ask about this entry…"
                                disabled={!hasAI}
                                className="h-8 min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 text-xs focus:border-teal-600 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                              />
                              <Button
                                size="icon"
                                onClick={() => void ask()}
                                disabled={!chatInput.trim() || chatBusy || !hasAI}
                                aria-label="Send question"
                                className="h-8 w-8"
                              >
                                <Send size={13} />
                              </Button>
                            </div>
                            {!hasAI && (
                              <p className="mt-1.5 text-[11px] text-slate-400">
                                Add an AI provider in Settings to ask questions.
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => openEntry(node)}
                          title={isOpen ? 'Hide questions' : 'Ask about this entry'}
                          aria-label={isOpen ? 'Hide questions' : 'Ask about this entry'}
                        >
                          <MessageCircle size={13} className={isOpen ? 'text-teal-600' : undefined} />
                        </Button>
                        {node.startPage && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => void goToPage(node.startPage)}
                            title={`Read from page ${node.startPage}`}
                            aria-label={`Read from page ${node.startPage}`}
                          >
                            <BookOpen size={13} />
                          </Button>
                        )}
                        {isChapter && (
                          <Button
                            variant="secondary"
                            size="sm"
                            className="h-7"
                            onClick={() => void enrich(node)}
                            disabled={!hasAI || !!busyChapter}
                            title={
                              hasAI
                                ? 'One request explains this chapter and its subtopics'
                                : 'Configure an AI provider to enrich'
                            }
                          >
                            {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
                            Enrich
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
          )}
        </div>

        {openNode && (
          <aside className="hidden w-[min(300px,30vw)] shrink-0 border-l border-slate-200 bg-white p-4 lg:block dark:border-slate-800 dark:bg-slate-900">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Selected</div>
            <h2 className="mt-0.5 text-sm font-semibold">{openNode.title}</h2>
            {openNode.startPage && (
              <div className="mt-1 font-mono text-[11px] text-slate-400">
                p. {openNode.startPage}
                {openNode.endPage && openNode.endPage > openNode.startPage ? `–${openNode.endPage}` : ''}
              </div>
            )}
            <div className="mt-4 space-y-2">
              <Button variant="secondary" size="sm" className="w-full" onClick={() => void goToPage(openNode.startPage)} disabled={!openNode.startPage}>
                <BookOpen size={13} /> Read from here
              </Button>
              <Button variant="secondary" size="sm" className="w-full" onClick={() => setRoute({ name: 'quizzes', documentId })}>
                <ListChecks size={13} /> Quiz this document
              </Button>
            </div>
            <p className="mt-4 text-[11.5px] leading-relaxed text-slate-500">
              Entries come from the book. AI only writes the explanations and answers questions here.
            </p>
          </aside>
        )}
      </div>

      <div className="flex h-8 shrink-0 items-center justify-between border-t border-slate-200 bg-white px-4 text-[10px] text-slate-400 dark:border-slate-800 dark:bg-slate-900">
        <span>Contents come from the book · click the speech bubble to ask about any entry</span>
        <span className="hidden sm:inline">{enrichedCount} of {totalEntries} explained</span>
      </div>
    </div>
  )
}