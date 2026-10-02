// Notebooks page (spec §21-22 & AI Study Notes / Notebook Compilation workflow).
// Manages AI-generated and user study notes, organizes notes by book,
// compiles notes into structured study notebooks with AI, and exports publication-quality PDFs.

import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { useNotes } from '../stores/useNotes'
import { useAI } from '../stores/useAI'
import { queryAll } from '../lib/db'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatDuration } from '../lib/platform'
import { exportCompiledNotebookPdf, exportNotebookPdf, printCompiledNotebook } from '../lib/notebookPdf'
import { compileNotebookAI } from '../lib/ai'
import type { CompiledNotebook, Note } from '../types'
import { FormattedMessage } from '../components/ai/FormattedMessage'
import {
  FileDown,
  Printer,
  Loader2,
  NotebookPen,
  Star,
  Sparkles,
  Check,
  CheckSquare,
  Square,
  Trash2,
  Edit3,
  ArrowUp,
  ArrowDown,
  Search,
  X,
  Tag,
  BookMarked,
  BookOpen,
  Layers,
  AlertCircle,
  RotateCcw,
  Presentation,
  FileText,
} from 'lucide-react'
import { clsx } from 'clsx'

interface NotebookData {
  doc: { title: string; author?: string; pages: number; word_count: number; chapters_done: number }
  sections: { title: string; level: number; word_count: number; start_page?: number }[]
  strong: ConceptRow[]
  weak: ConceptRow[]
  asked: ConceptRow[]
  mistakes: MistakeRow[]
  attempts: { score: number; completed_at: string; total: number; correct: number }[]
  totals: { time_s: number; questions: number; pages_visited: number }
}

interface ConceptRow {
  name: string
  confidence: number
  times_asked: number
  quiz_correct: number
  quiz_total: number
  explanations: number
  definition?: string
}

interface MistakeRow {
  question: string
  chosen: string
  correct: string
  explanation?: string
  created_at: string
}

export function NotebooksPage({ documentId }: { documentId?: string }) {
  const setRoute = useApp((s) => s.setRoute)
  const settings = useApp((s) => s.settings)
  const activeProvider = useAI((s) => s.activeProvider)
  const { documents } = useLibrary()

  // Selected document for notes
  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    if (documentId && documents.some((d) => d.id === documentId)) return documentId
    return documents[0]?.id ?? ''
  })

  // Sync selectedDocId when documentId prop changes
  useEffect(() => {
    if (documentId && documents.some((d) => d.id === documentId)) {
      setSelectedDocId(documentId)
    }
  }, [documentId, documents])

  // If initial selection is empty and documents load, pick the first document
  useEffect(() => {
    if (!selectedDocId && documents.length > 0) {
      setSelectedDocId(documents[0].id)
    }
  }, [selectedDocId, documents])

  // Active view tab: 'notes' (primary study notebook workflow) or 'analytics'
  const [viewTab, setViewTab] = useState<'notes' | 'analytics'>('notes')

  // Notes state
  const {
    notes,
    loading: notesLoading,
    selectedNoteIds,
    loadNotes,
    toggleSelectNote,
    selectAllNotes,
    deselectAllNotes,
    editNote,
    removeNote,
    reorder,
  } = useNotes()

  // Load notes whenever selected document changes
  useEffect(() => {
    if (selectedDocId) {
      void loadNotes(selectedDocId)
    }
  }, [selectedDocId, loadNotes])

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)

  // Edit note dialog state
  const [editingNote, setEditingNote] = useState<Note | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editContent, setEditContent] = useState('')
  const [editTags, setEditTags] = useState('')

  // AI Compilation state
  const [compiling, setCompiling] = useState(false)
  const [compileError, setCompileError] = useState<string | null>(null)
  const [compiledNotebook, setCompiledNotebook] = useState<CompiledNotebook | null>(null)
  const [showCompileModal, setShowCompileModal] = useState(false)
  const [exportingPdf, setExportingPdf] = useState(false)
  const [exportSuccess, setExportSuccess] = useState(false)
  const [exportLayout, setExportLayout] = useState<'slides' | 'document'>('slides')

  // Learning history analytics state (legacy tab)
  const [data, setData] = useState<Record<string, NotebookData>>({})
  const [generating, setGenerating] = useState<Record<string, boolean>>({})

  // Current document object
  const activeDocument = useMemo(
    () => documents.find((d) => d.id === selectedDocId),
    [documents, selectedDocId],
  )

  // All unique tags across notes for active book
  const allTags = useMemo(() => {
    const set = new Set<string>()
    notes.forEach((n) => {
      n.tags?.forEach((t) => {
        const clean = t.trim().replace(/^#/, '')
        if (clean) set.add(clean)
      })
    })
    return Array.from(set).sort()
  }, [notes])

  // Filtered notes based on search & tag
  const filteredNotes = useMemo(() => {
    return notes.filter((n) => {
      const matchSearch =
        !searchQuery.trim() ||
        n.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.chapter_title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        n.tags?.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()))

      const matchTag =
        !selectedTag ||
        n.tags?.some((t) => t.trim().replace(/^#/, '').toLowerCase() === selectedTag.toLowerCase())

      return matchSearch && matchTag
    })
  }, [notes, searchQuery, selectedTag])

  // Reorder helpers
  const handleMoveNote = async (noteId: string, direction: 'up' | 'down') => {
    if (!selectedDocId) return
    const index = notes.findIndex((n) => n.id === noteId)
    if (index === -1) return
    const targetIndex = direction === 'up' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= notes.length) return

    const newOrder = [...notes]
    const [moved] = newOrder.splice(index, 1)
    newOrder.splice(targetIndex, 0, moved)
    await reorder(
      selectedDocId,
      newOrder.map((n) => n.id),
    )
  }

  // Open edit modal
  const handleStartEdit = (note: Note) => {
    setEditingNote(note)
    setEditTitle(note.title)
    setEditContent(note.content)
    setEditTags(note.tags ? note.tags.join(', ') : '')
  }

  // Save edited note
  const handleSaveEdit = async () => {
    if (!editingNote) return
    const parsedTags = editTags
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean)

    await editNote(editingNote.id, {
      title: editTitle.trim() || 'Untitled Note',
      content: editContent.trim(),
      tags: parsedTags,
    })
    setEditingNote(null)
  }

  // Handle notebook compilation
  const handleCompileNotebook = async () => {
    if (!activeDocument) return
    const notesToCompile = notes.filter((n) => selectedNoteIds.includes(n.id))
    if (notesToCompile.length === 0) return

    if (!activeProvider) {
      setCompileError('No AI provider configured. Add an API key in Settings → AI to compile notebooks.')
      setShowCompileModal(true)
      return
    }

    setShowCompileModal(true)
    setCompiling(true)
    setCompileError(null)

    try {
      const result = await compileNotebookAI(
        {
          documentTitle: activeDocument.title,
          author: activeDocument.author,
          notes: notesToCompile,
          modelOverride: settings.ai_model !== 'auto' ? settings.ai_model : undefined,
        },
        { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'balanced' },
      )
      setCompiledNotebook(result)
    } catch (e) {
      console.error('Compilation failed:', e)
      setCompileError(e instanceof Error ? e.message : 'Notebook compilation failed')
    } finally {
      setCompiling(false)
    }
  }

  // Handle PDF Export of Compiled Notebook
  const handleExportCompiledPdf = async () => {
    if (!compiledNotebook) return
    setExportingPdf(true)
    setExportSuccess(false)
    try {
      const saved = await exportCompiledNotebookPdf(compiledNotebook, { layout: exportLayout })
      if (saved) {
        setExportSuccess(true)
        setTimeout(() => setExportSuccess(false), 3500)
      }
    } catch (e) {
      console.error('PDF Export Error:', e)
      alert(`Could not export PDF: ${e instanceof Error ? e.message : 'PDF error'}`)
    } finally {
      setExportingPdf(false)
    }
  }

  // Legacy analytics build
  const buildNotebook = async (docId: string) => {
    if (!docId || data[docId]) return
    setGenerating((g) => ({ ...g, [docId]: true }))
    try {
      const doc = await queryAll<NotebookData['doc']>('SELECT * FROM documents WHERE id = ?1', [docId])
      if (!doc[0]) return
      const sections = await queryAll<NotebookData['sections'][number]>(
        'SELECT title, level, word_count, start_page FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
        [docId],
      )
      const concepts = await queryAll<ConceptRow>(
        `SELECT c.name, l.confidence, l.times_asked, l.quiz_correct, l.quiz_total, l.explanations, c.definition
         FROM learner_concept_state l JOIN concepts c ON c.id = l.concept_id
         WHERE c.document_id = ?1`,
        [docId],
      )
      const rawMistakes = await queryAll<{
        question: string
        options: string
        correct_idx: number
        detail?: string
        explanation?: string
        created_at: string
      }>(
        `SELECT q.question, q.options, q.correct_idx, q.explanation, qe.detail, qe.created_at
         FROM learning_evidence qe
         JOIN quiz_questions q ON q.id = qe.question_id
         WHERE qe.document_id = ?1 AND qe.kind = 'quiz_answer' AND qe.value = 0
         ORDER BY qe.created_at DESC
         LIMIT 20`,
        [docId],
      )
      const mistakes: MistakeRow[] = rawMistakes.map((r) => {
        let options: string[] = []
        try {
          options = JSON.parse(r.options) as string[]
        } catch {
          /* noop */
        }
        let chosenIdx: number | undefined
        try {
          chosenIdx = (JSON.parse(r.detail ?? '{}') as { chosen?: number }).chosen
        } catch {
          /* noop */
        }
        return {
          question: r.question,
          chosen: chosenIdx !== undefined ? (options[chosenIdx] ?? '') : '',
          correct: options[r.correct_idx] ?? '',
          explanation: r.explanation,
          created_at: r.created_at,
        }
      })
      const attempts = await queryAll<NotebookData['attempts'][number]>(
        'SELECT score, completed_at, total, correct FROM quiz_attempts WHERE document_id = ?1 ORDER BY completed_at DESC LIMIT 30',
        [docId],
      )
      const t = await queryAll<{ time_s: number; pages: number }>(
        `SELECT COALESCE(SUM(s.duration_s),0) AS time_s, COALESCE(MAX(s.pages_visited),0) AS pages
         FROM study_sessions s WHERE s.document_id = ?1`,
        [docId],
      )
      const qs = await queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM questions WHERE document_id = ?1', [docId])

      const sorted = [...concepts].sort((a, b) => a.confidence - b.confidence)
      const weak = sorted.filter((c) => c.confidence < 0.5).slice(0, 12)
      const strong = sorted.filter((c) => c.confidence >= 0.7).slice(0, 10)
      const asked = [...concepts].sort((a, b) => b.times_asked - a.times_asked).slice(0, 8)

      setData((prev) => ({
        ...prev,
        [docId]: {
          doc: doc[0],
          sections,
          strong,
          weak,
          asked,
          mistakes,
          attempts,
          totals: { time_s: t[0]?.time_s ?? 0, questions: qs[0]?.n ?? 0, pages_visited: t[0]?.pages ?? 0 },
        },
      }))
    } catch (e) {
      console.error(e)
    } finally {
      setGenerating((g) => ({ ...g, [docId]: false }))
    }
  }

  const exportLegacyPDF = async (nb: NotebookData) => {
    try {
      await exportNotebookPdf({
        docTitle: nb.doc.title,
        author: nb.doc.author,
        totals: nb.totals,
        sections: nb.sections,
        weak: nb.weak,
        strong: nb.strong.map((s) => ({ name: s.name })),
        mistakes: nb.mistakes.map((m) => ({ question: m.question, correct: m.correct })),
        attempts: nb.attempts,
      })
    } catch (e) {
      console.error(e)
      alert(`Could not export PDF: ${e instanceof Error ? e.message : 'PDF error'}`)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-slate-50/50 dark:bg-slate-950/40">
      <PageHeader
        title="Study Notebooks"
        subtitle="AI-powered note management, compilation, and publication-ready study notebooks"
      />

      <div className="px-6 pb-16 max-w-6xl mx-auto space-y-6">
        {/* Navigation Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewTab('notes')}
              className={clsx(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                viewTab === 'notes'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800',
              )}
            >
              <BookMarked size={14} />
              <span>Study Notes & Notebook Compiler</span>
              {notes.length > 0 && (
                <span
                  className={clsx(
                    'px-1.5 py-0.2 rounded-full text-[10.5px]',
                    viewTab === 'notes'
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300',
                  )}
                >
                  {notes.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setViewTab('analytics')}
              className={clsx(
                'flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                viewTab === 'analytics'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800',
              )}
            >
              <Layers size={14} />
              <span>Learning History & Quiz Analytics</span>
            </button>
          </div>
        </div>

        {/* ── TAB 1: STUDY NOTES & AI COMPILER ───────────────────────────── */}
        {viewTab === 'notes' && (
          <div className="space-y-6">
            {documents.length === 0 ? (
              <Card>
                <CardBody className="py-12 text-center text-sm text-slate-400">
                  <BookOpen size={36} className="mx-auto text-slate-300 dark:text-slate-600 mb-3" />
                  <p className="font-medium text-slate-700 dark:text-slate-300">Your library is empty</p>
                  <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                    Add documents to your library to start highlighting passages and generating study notes with Deniz AI.
                  </p>
                  <div className="mt-4">
                    <Button variant="secondary" onClick={() => setRoute({ name: 'library' })}>
                      Go to library
                    </Button>
                  </div>
                </CardBody>
              </Card>
            ) : (
              <>
                {/* Book Selector & Global Compilation Action Bar */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 p-3.5 rounded-xl shadow-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                      <BookMarked size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                        Active Textbook
                      </div>
                      <select
                        value={selectedDocId}
                        onChange={(e) => setSelectedDocId(e.target.value)}
                        className="font-semibold text-sm text-slate-800 dark:text-slate-100 bg-transparent focus:outline-none cursor-pointer max-w-xs sm:max-w-md truncate"
                      >
                        {documents.map((d) => (
                          <option key={d.id} value={d.id} className="dark:bg-slate-900">
                            {d.title}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    {selectedDocId && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setRoute({ name: 'study', documentId: selectedDocId })}
                        className="text-xs"
                      >
                        <BookOpen size={13} /> Open Reader
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={handleCompileNotebook}
                      disabled={notes.length === 0 || selectedNoteIds.length === 0 || compiling}
                      className="bg-teal-600 hover:bg-teal-700 text-white shadow-xs text-xs font-semibold"
                    >
                      {compiling ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Sparkles size={13} />
                      )}
                      <span>
                        Generate Notebook ({notes.filter((n) => selectedNoteIds.includes(n.id)).length})
                      </span>
                    </Button>
                  </div>
                </div>

                {/* Search, Filter, and Selection Controls */}
                {notes.length > 0 && (
                  <div className="space-y-3">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                      {/* Search box */}
                      <div className="relative flex-1 max-w-md">
                        <Search
                          size={14}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search notes by concept, content, or tag…"
                          className="w-full pl-9 pr-8 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:text-slate-100"
                        />
                        {searchQuery && (
                          <button
                            onClick={() => setSearchQuery('')}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {/* Select All / Deselect All Controls */}
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {selectedNoteIds.length} of {notes.length} notes selected for notebook
                        </span>
                        <div className="flex items-center gap-1 border-l border-slate-200 dark:border-slate-800 pl-2">
                          <button
                            onClick={selectAllNotes}
                            className="px-2 py-1 rounded text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                          >
                            Select All
                          </button>
                          <button
                            onClick={deselectAllNotes}
                            className="px-2 py-1 rounded text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            Deselect All
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Tag filter pills */}
                    {allTags.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[11px] font-medium text-slate-400 mr-1 flex items-center gap-1">
                          <Tag size={11} /> Tags:
                        </span>
                        {selectedTag && (
                          <button
                            onClick={() => setSelectedTag(null)}
                            className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 cursor-pointer"
                          >
                            <span>All tags</span>
                            <X size={10} />
                          </button>
                        )}
                        {allTags.map((tag) => {
                          const isSelected = selectedTag?.toLowerCase() === tag.toLowerCase()
                          return (
                            <button
                              key={tag}
                              onClick={() => setSelectedTag(isSelected ? null : tag)}
                              className={clsx(
                                'px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer',
                                isSelected
                                  ? 'bg-teal-600 text-white'
                                  : 'bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 hover:bg-teal-100',
                              )}
                            >
                              #{tag}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Notes List */}
                {notesLoading ? (
                  <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                    <Loader2 size={24} className="animate-spin text-teal-600" />
                    <span className="text-xs">Loading study notes…</span>
                  </div>
                ) : notes.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-800 p-8 text-center bg-white dark:bg-slate-900/60">
                    <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-full bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 mb-3">
                      <Sparkles size={22} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      No study notes yet for "{activeDocument?.title}"
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto leading-relaxed">
                      You can create study notes while reading using the <strong>/note</strong> command in Deniz Chat.
                    </p>
                    <div className="mt-4 inline-flex flex-col sm:flex-row gap-2 text-left bg-slate-50 dark:bg-slate-800/80 p-3 rounded-lg border border-slate-200/80 dark:border-slate-700/60 text-xs">
                      <div>
                        <span className="font-semibold text-teal-700 dark:text-teal-300">Scenario A:</span>{' '}
                        Highlight text → Click <em>Ask Deniz</em> → Type <code>/note summarize this</code>
                      </div>
                      <div className="border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-700 pt-2 sm:pt-0 sm:pl-3">
                        <span className="font-semibold text-teal-700 dark:text-teal-300">Scenario B:</span>{' '}
                        Type <code>/note extract key definitions</code> in chat
                      </div>
                    </div>
                    <div className="mt-5">
                      {selectedDocId && (
                        <Button
                          onClick={() => setRoute({ name: 'study', documentId: selectedDocId })}
                          className="bg-teal-600 hover:bg-teal-700 text-white text-xs"
                        >
                          <BookOpen size={13} /> Open "{activeDocument?.title}" in Reader
                        </Button>
                      )}
                    </div>
                  </div>
                ) : filteredNotes.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400">
                    No notes match your search or filter.
                    <button
                      onClick={() => {
                        setSearchQuery('')
                        setSelectedTag(null)
                      }}
                      className="ml-2 text-teal-600 hover:underline"
                    >
                      Clear filters
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredNotes.map((note, index) => {
                      const isSelected = selectedNoteIds.includes(note.id)
                      const isFirst = index === 0
                      const isLast = index === filteredNotes.length - 1

                      return (
                        <div
                          key={note.id}
                          className={clsx(
                            'group relative rounded-xl border bg-white dark:bg-slate-900 transition-all p-4 shadow-2xs',
                            isSelected
                              ? 'border-teal-300/80 dark:border-teal-700/60 ring-1 ring-teal-500/20'
                              : 'border-slate-200/80 dark:border-slate-800 opacity-80 hover:opacity-100',
                          )}
                        >
                          <div className="flex items-start gap-3">
                            {/* Checkbox */}
                            <button
                              type="button"
                              onClick={() => toggleSelectNote(note.id)}
                              className="mt-0.5 shrink-0 text-slate-400 hover:text-teal-600 transition-colors cursor-pointer"
                              title={isSelected ? 'Exclude from compiled notebook' : 'Include in compiled notebook'}
                            >
                              {isSelected ? (
                                <CheckSquare size={18} className="text-teal-600 dark:text-teal-400" />
                              ) : (
                                <Square size={18} />
                              )}
                            </button>

                            {/* Main Card Body */}
                            <div className="flex-1 min-w-0 space-y-2">
                              {/* Header & Meta */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-100">
                                    {note.title}
                                  </h4>
                                  {note.chapter_title && (
                                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                                      {note.chapter_title}
                                    </span>
                                  )}
                                  {note.page_number && (
                                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                                      p. {note.page_number}
                                    </span>
                                  )}
                                </div>

                                {/* Reorder, Edit, Delete Actions */}
                                <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => void handleMoveNote(note.id, 'up')}
                                    disabled={isFirst}
                                    className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer"
                                    title="Move note up"
                                    aria-label="Move note up"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    onClick={() => void handleMoveNote(note.id, 'down')}
                                    disabled={isLast}
                                    className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-20 cursor-pointer"
                                    title="Move note down"
                                    aria-label="Move note down"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                  <button
                                    onClick={() => handleStartEdit(note)}
                                    className="p-1 rounded text-slate-400 hover:text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                                    title="Edit note"
                                    aria-label="Edit note"
                                  >
                                    <Edit3 size={13} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (confirm(`Delete note "${note.title}"?`)) {
                                        void removeNote(note.id)
                                      }
                                    }}
                                    className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                    title="Delete note"
                                    aria-label="Delete note"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                </div>
                              </div>

                              {/* Selected passage quote excerpt if available */}
                              {note.selected_text && (
                                <div className="rounded-md border-l-2 border-teal-500 bg-teal-50/50 dark:bg-teal-950/20 px-2.5 py-1.5 text-[11px] italic text-slate-600 dark:text-slate-300">
                                  "{note.selected_text}"
                                </div>
                              )}

                              {/* Formatted Markdown Content */}
                              <div className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                                <FormattedMessage content={note.content} />
                              </div>

                              {/* Footer Tags & Timestamp */}
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                                <div className="flex flex-wrap items-center gap-1">
                                  {note.tags && note.tags.length > 0 ? (
                                    note.tags.map((tag) => (
                                      <span
                                        key={tag}
                                        className="rounded-full bg-slate-100 dark:bg-slate-800/90 px-2 py-0.2 text-[10px] font-medium text-slate-600 dark:text-slate-300"
                                      >
                                        #{tag.replace(/^#/, '')}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-[10px] text-slate-400">No tags</span>
                                  )}
                                </div>
                                <span className="text-[10px] text-slate-400">
                                  {new Date(note.created_at).toLocaleDateString(undefined, {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ── TAB 2: LEARNING HISTORY & ANALYTICS (LEGACY TAB) ──────────── */}
        {viewTab === 'analytics' && (
          <div className="space-y-4">
            {documents.length === 0 ? (
              <Card>
                <CardBody className="py-10 text-center text-sm text-slate-400">
                  Add documents to view analytics.
                  <div className="mt-3">
                    <Button variant="secondary" onClick={() => setRoute({ name: 'library' })}>
                      Go to library
                    </Button>
                  </div>
                </CardBody>
              </Card>
            ) : (
              documents.map((d) => {
                const nb: NotebookData | undefined = data[d.id]
                const busy = generating[d.id]
                return (
                  <Card key={d.id}>
                    <CardHeader className="flex items-center justify-between">
                      <CardTitle>{d.title}</CardTitle>
                      <div className="flex items-center gap-1">
                        {nb && (
                          <Button variant="ghost" size="sm" onClick={() => void exportLegacyPDF(nb)}>
                            <FileDown size={13} /> Export PDF
                          </Button>
                        )}
                        {!nb && (
                          <Button size="sm" onClick={() => buildNotebook(d.id)} disabled={busy}>
                            {busy ? <Loader2 size={13} className="animate-spin" /> : <NotebookPen size={13} />}
                            {busy ? 'Building…' : 'Generate analytics'}
                          </Button>
                        )}
                      </div>
                    </CardHeader>
                    {!nb ? (
                      <CardBody>
                        <p className="text-[12.5px] leading-relaxed text-slate-400">
                          Combines your study history, quiz performance, and weak concepts into a personalized revision summary.
                        </p>
                      </CardBody>
                    ) : (
                      <NotebookPreview nb={nb} />
                    )}
                  </Card>
                )
              })
            )}
          </div>
        )}
      </div>

      {/* ── EDIT NOTE MODAL ────────────────────────────────────────────── */}
      {editingNote && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Edit Study Note</h3>
              <button
                onClick={() => setEditingNote(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Content (Markdown supported)
                </label>
                <textarea
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  rows={8}
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:text-slate-100 font-mono leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="algorithms, dynamic programming, sorting"
                  className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:text-slate-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Button variant="secondary" size="sm" onClick={() => setEditingNote(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleSaveEdit} className="bg-teal-600 hover:bg-teal-700 text-white">
                Save Changes
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── COMPILED NOTEBOOK PREVIEW & EXPORT MODAL ───────────────────── */}
      {showCompileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="flex flex-col h-[90vh] w-full max-w-4xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-3.5 bg-slate-50/80 dark:bg-slate-900/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-600 text-white">
                  <Sparkles size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Compiled Study Notebook
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {activeDocument?.title} · Non-destructive synthesis
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {compiledNotebook && (
                  <Button
                    size="sm"
                    onClick={handleExportCompiledPdf}
                    disabled={exportingPdf}
                    className="bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs"
                  >
                    {exportingPdf ? (
                      <Loader2 size={13} className="animate-spin" />
                    ) : (
                      <FileDown size={13} />
                    )}
                    <span>{exportingPdf ? 'Generating PDF…' : 'Export to PDF'}</span>
                  </Button>
                )}
                <button
                  onClick={() => setShowCompileModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {compiling ? (
                <div className="py-20 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="relative flex items-center justify-center">
                    <div className="h-16 w-16 rounded-full border-4 border-teal-200 dark:border-teal-900 border-t-teal-600 animate-spin" />
                    <Sparkles size={24} className="absolute text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Synthesizing Study Notebook…
                    </h4>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Deniz AI is organizing your notes into coherent chapters, removing redundancies, and crafting high-yield takeaways.
                    </p>
                  </div>
                </div>
              ) : compileError ? (
                <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                  <AlertCircle size={36} className="text-rose-500" />
                  <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    Compilation Notice
                  </h4>
                  <p className="text-xs text-slate-500 max-w-md">{compileError}</p>
                  <Button size="sm" onClick={handleCompileNotebook} className="mt-2 text-xs">
                    <RotateCcw size={13} /> Try Again
                  </Button>
                </div>
              ) : compiledNotebook ? (
                <div className="space-y-6 max-w-3xl mx-auto">
                  {/* Notebook Title Banner */}
                  <div className="rounded-xl border border-teal-200/80 bg-teal-50/50 dark:border-teal-800/60 dark:bg-teal-950/20 p-5 space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                      AI Study Companion
                    </span>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {compiledNotebook.title}
                    </h2>
                    {compiledNotebook.subtitle && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                        {compiledNotebook.subtitle}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3 pt-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>{compiledNotebook.total_notes_compiled} notes synthesized</span>
                      <span>·</span>
                      <span>{compiledNotebook.chapters.length} chapter{compiledNotebook.chapters.length === 1 ? '' : 's'}</span>
                      <span>·</span>
                      <span>
                        {new Date(compiledNotebook.generated_at).toLocaleDateString(undefined, {
                          month: 'long',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  </div>

                  {/* Key Themes Chips */}
                  {compiledNotebook.key_themes && compiledNotebook.key_themes.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Key Themes & Focus Areas
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {compiledNotebook.key_themes.map((theme, i) => (
                          <span
                            key={i}
                            className="rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-200"
                          >
                            {theme}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Table of Contents Summary */}
                  <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2.5">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Table of Contents
                    </h4>
                    <div className="space-y-1.5 text-xs">
                      {compiledNotebook.chapters.map((ch, idx) => (
                        <div key={idx} className="space-y-1">
                          <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                            <span>Chapter {idx + 1}: {ch.title}</span>
                            <span className="text-[11px] font-normal text-slate-400">
                              {ch.sections.length} section{ch.sections.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <div className="pl-4 space-y-0.5 text-slate-500 dark:text-slate-400 text-[11.5px]">
                            {ch.sections.map((s, sIdx) => (
                              <div key={sIdx} className="truncate">
                                {idx + 1}.{sIdx + 1} {s.title}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Chapters and Sections Details */}
                  <div className="space-y-6 pt-2">
                    {compiledNotebook.chapters.map((ch, chIdx) => (
                      <div
                        key={chIdx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
                      >
                        {/* Chapter Title & Summary */}
                        <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                            Chapter {chIdx + 1}
                          </div>
                          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                            {ch.title}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 italic">
                            {ch.summary}
                          </p>
                        </div>

                        {/* Chapter Sections */}
                        <div className="space-y-5">
                          {ch.sections.map((sec, sIdx) => (
                            <div key={sIdx} className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <h4 className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                                  {chIdx + 1}.{sIdx + 1} {sec.title}
                                </h4>
                                {sec.source_pages && sec.source_pages.length > 0 && (
                                  <span className="text-[10px] text-slate-400">
                                    Source: p. {sec.source_pages.join(', ')}
                                  </span>
                                )}
                              </div>

                              <div className="text-[12.5px] leading-relaxed text-slate-700 dark:text-slate-200">
                                <FormattedMessage content={sec.content} />
                              </div>

                              {sec.takeaway && (
                                <div className="mt-2 rounded-lg border-l-3 border-teal-600 bg-teal-50/60 dark:bg-teal-950/30 p-2.5 text-xs text-teal-950 dark:text-teal-200">
                                  <span className="font-bold text-[10px] uppercase tracking-wider text-teal-700 dark:text-teal-400 block mb-0.5">
                                    Key Takeaway
                                  </span>
                                  {sec.takeaway}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-6 py-3 bg-slate-50 dark:bg-slate-900/90 shrink-0 gap-3">
              {compiledNotebook ? (
                <div className="flex items-center gap-1.5 bg-slate-200/80 dark:bg-slate-800 p-0.5 rounded-lg text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setExportLayout('slides')}
                    className={clsx(
                      'px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                      exportLayout === 'slides'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
                    )}
                    title="Export as widescreen PowerPoint-style landscape presentation slides"
                  >
                    <Presentation size={13} />
                    <span>PowerPoint Slides</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportLayout('document')}
                    className={clsx(
                      'px-2.5 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                      exportLayout === 'document'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
                    )}
                    title="Export as classic A4 portrait study document"
                  >
                    <FileText size={13} />
                    <span>A4 Document</span>
                  </button>
                </div>
              ) : (
                <span className="text-xs text-slate-400">
                  Original notes remain saved and unmodified in your collection.
                </span>
              )}

              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setShowCompileModal(false)}>
                  Close
                </Button>
                {compiledNotebook && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => printCompiledNotebook(compiledNotebook, { layout: exportLayout })}
                      className="border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Open native print dialog for 100% Vector PDF or printing"
                    >
                      <Printer size={13} />
                      <span>Print / Vector PDF</span>
                    </Button>
                    <Button
                      size="sm"
                      onClick={handleExportCompiledPdf}
                      disabled={exportingPdf}
                      className={clsx(
                        'text-white text-xs font-semibold transition-all',
                        exportSuccess ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-teal-600 hover:bg-teal-700',
                      )}
                    >
                      {exportingPdf ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : exportSuccess ? (
                        <Check size={13} />
                      ) : (
                        <FileDown size={13} />
                      )}
                      <span>
                        {exportingPdf
                          ? 'Exporting…'
                          : exportSuccess
                            ? 'PDF Exported!'
                            : exportLayout === 'slides'
                              ? 'Export Slides (PDF)'
                              : 'Export Document (PDF)'}
                      </span>
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function NotebookPreview({ nb }: { nb: NotebookData }) {
  const isBlank = !nb.weak.length && !nb.attempts.length && nb.totals.time_s === 0
  return (
    <CardBody className="space-y-5 print:space-y-4">
      {isBlank && (
        <p className="rounded-lg bg-amber-500/10 p-3 text-[12.5px] text-amber-600 dark:text-amber-400">
          This notebook is minimal because we haven't seen much studying yet. Take quizzes and ask
          questions to get a personalized review guide.
        </p>
      )}

      <div className="grid grid-cols-3 gap-3">
        <MiniStat label="Study time" value={formatDuration(nb.totals.time_s)} />
        <MiniStat label="Questions asked" value={String(nb.totals.questions)} />
        <MiniStat label="Pages covered" value={String(nb.totals.pages_visited)} />
      </div>

      {nb.sections.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">2. Knowledge map</h4>
          <div className="max-h-48 space-y-0.5 overflow-y-auto font-mono text-[11.5px] text-slate-500 dark:text-slate-300">
            {nb.sections.map((s) => (
              <div key={s.title} style={{ paddingLeft: s.level * 10 }}>
                {s.level <= 1 ? '▸ ' : '  '} {s.title} <span className="text-slate-400">(p.{s.start_page ?? '?'})</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {nb.weak.length > 0 && (
        <section>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-rose-500">
            <Star size={11} /> Concepts I struggled with — prioritized
          </h4>
          <div className="space-y-2">
            {nb.weak.map((w) => (
              <div
                key={w.name}
                className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-3 text-xs dark:bg-rose-500/10"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{w.name}</span>
                  <Badge tone="rose">{Math.round(w.confidence * 100)}%</Badge>
                </div>
                {w.definition && <p className="mt-1 text-slate-500 dark:text-slate-300">{w.definition}</p>}
                <div className="mt-1.5 flex gap-3 text-[10.5px] text-slate-400">
                  {w.quiz_total > 0 && <span>Quiz {w.quiz_correct}/{w.quiz_total}</span>}
                  {w.times_asked > 0 && <span>Asked {w.times_asked}x</span>}
                  {w.explanations > 0 && <span>Explained {w.explanations}x</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </CardBody>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200/60 bg-slate-50/50 p-2.5 dark:border-slate-800 dark:bg-slate-900/50">
      <div className="text-[10px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-0.5 text-base font-semibold text-slate-900 dark:text-slate-100">{value}</div>
    </div>
  )
}