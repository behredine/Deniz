// Notebooks page (spec §21-22 & AI Study Notes / Notebook Compilation workflow).
// Manages AI-generated and user study notes, organizes notes by book,
// compiles notes into structured study notebooks with AI, and exports publication-quality PDFs.

import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { useNotes } from '../stores/useNotes'
import { useAI } from '../stores/useAI'
import { useReader } from '../stores/useReader'
import { Card, CardBody } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { exportCompiledNotebookPdf, printCompiledNotebook } from '../lib/notebookPdf'
import { compileNotebookAI, editSlideAI } from '../lib/ai'
import { renderDiagramSvg, getCanonicalDiagramForTopic } from '../lib/diagramRenderer'
import type { CompiledNotebook, CompiledSection, Note } from '../types'
import { FormattedMessage } from '../components/ai/FormattedMessage'
import { BrandIcon } from '../components/ui/BrandIcon'
import { toast } from '../stores/useToast'
import {
  FileDown,
  Printer,
  Loader2,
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
  AlertCircle,
  RotateCcw,
  Presentation,
  FileText,
  Undo2,
  Plus,
  Sliders,
  Send,
  ChevronLeft,
  ChevronRight,
  Workflow,
  Copy,
} from 'lucide-react'
import { clsx } from 'clsx'

export function NotebooksPage({ documentId }: { documentId?: string }) {
  const setRoute = useApp((s) => s.setRoute)
  const settings = useApp((s) => s.settings)
  const activeProvider = useAI((s) => s.activeProvider)
  const { documents } = useLibrary()
  const readerDocument = useReader((s) => s.document)

  // Selected document for notes: default to current reading section book if available
  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    if (documentId && documents.some((d) => d.id === documentId)) return documentId
    if (readerDocument?.id && documents.some((d) => d.id === readerDocument.id)) return readerDocument.id
    return documents[0]?.id ?? ''
  })

  // Sync selectedDocId when documentId prop or reader document changes
  useEffect(() => {
    if (documentId && documents.some((d) => d.id === documentId)) {
      setSelectedDocId(documentId)
    } else if (!documentId && readerDocument?.id && documents.some((d) => d.id === readerDocument.id) && !selectedDocId) {
      setSelectedDocId(readerDocument.id)
    }
  }, [documentId, readerDocument?.id, documents, selectedDocId])

  // If initial selection is empty and documents load, pick the reader book first, then fallback to first document
  useEffect(() => {
    if (!selectedDocId && documents.length > 0) {
      const activeReaderDoc = readerDocument?.id && documents.find((d) => d.id === readerDocument.id)
      setSelectedDocId(activeReaderDoc ? activeReaderDoc.id : documents[0].id)
    }
  }, [selectedDocId, documents, readerDocument?.id])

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
  const [exportLayout, setExportLayout] = useState<'slides' | 'document'>('document')

  // ── Presentation Slide Studio State ──────────────────────────
  const [activeSlideIndex, setActiveSlideIndex] = useState(0)
  const [undoStack, setUndoStack] = useState<CompiledNotebook[]>([])
  const [studioTab, setStudioTab] = useState<'copilot' | 'inspector'>('copilot')
  const [copilotInput, setCopilotInput] = useState('')
  const [copilotLoading, setCopilotLoading] = useState(false)
  const [copilotHistory, setCopilotHistory] = useState<Record<string, { role: 'user' | 'assistant'; content: string }[]>>({})
  const [editingTitleInline, setEditingTitleInline] = useState(false)
  const [inlineTitleValue, setInlineTitleValue] = useState('')
  const [editingTakeawayInline, setEditingTakeawayInline] = useState(false)
  const [inlineTakeawayValue, setInlineTakeawayValue] = useState('')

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
      setCompileError('To generate slide decks and notebooks, please connect an AI model in Settings.')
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
      setActiveSlideIndex(0)
      setUndoStack([])
      setCopilotHistory({})
    } catch (e) {
      console.error('Compilation failed:', e)
      setCompileError('We couldn\'t generate the presentation deck right now. Please check your connection and try again.')
    } finally {
      setCompiling(false)
    }
  }

  // Slide list computed for PowerPoint Slide Studio
  const slideList = useMemo(() => {
    if (!compiledNotebook) return []
    const list: {
      id: string
      type: 'cover' | 'agenda' | 'section'
      title: string
      chapterIndex?: number
      sectionIndex?: number
      chapterTitle?: string
      section?: CompiledSection
    }[] = []

    // Slide 1: Cover
    list.push({
      id: 'slide-cover',
      type: 'cover',
      title: compiledNotebook.title || 'Cover Slide',
    })

    // Slide 2: Agenda (if multi-chapter or > 3 sections)
    const totalSecs = compiledNotebook.chapters.reduce((acc, c) => acc + (c.sections?.length || 0), 0)
    if (compiledNotebook.chapters.length >= 2 || totalSecs >= 4) {
      list.push({
        id: 'slide-agenda',
        type: 'agenda',
        title: 'Executive Agenda & Roadmap',
      })
    }

    // Topic slides
    compiledNotebook.chapters.forEach((ch, chIdx) => {
      ch.sections.forEach((sec, sIdx) => {
        list.push({
          id: `slide-${chIdx}-${sIdx}`,
          type: 'section',
          title: sec.title || `Topic ${chIdx + 1}.${sIdx + 1}`,
          chapterIndex: chIdx,
          sectionIndex: sIdx,
          chapterTitle: ch.title,
          section: sec,
        })
      })
    })

    return list
  }, [compiledNotebook])

  // Bound activeSlideIndex
  useEffect(() => {
    if (activeSlideIndex >= slideList.length && slideList.length > 0) {
      setActiveSlideIndex(slideList.length - 1)
    }
  }, [slideList.length, activeSlideIndex])

  // Active section helper
  const activeSlide = slideList[activeSlideIndex]
  const activeSection = activeSlide?.type === 'section' ? activeSlide.section : undefined

  // Update current section with undo tracking
  const updateCurrentSection = (updates: Partial<CompiledSection>) => {
    if (!compiledNotebook || !activeSlide || activeSlide.type !== 'section') return
    const chIdx = activeSlide.chapterIndex!
    const sIdx = activeSlide.sectionIndex!

    setUndoStack((prev) => [...prev.slice(-10), compiledNotebook])

    const nextChapters = compiledNotebook.chapters.map((ch, cI) => {
      if (cI !== chIdx) return ch
      return {
        ...ch,
        sections: ch.sections.map((sec, sI) => {
          if (sI !== sIdx) return sec
          return { ...sec, ...updates }
        }),
      }
    })

    setCompiledNotebook({ ...compiledNotebook, chapters: nextChapters })
  }

  // Undo last edit
  const handleUndo = () => {
    if (undoStack.length === 0) return
    const prev = undoStack[undoStack.length - 1]
    setUndoStack((s) => s.slice(0, -1))
    setCompiledNotebook(prev)
  }

  // Add a new slide to current chapter
  const handleAddSlide = () => {
    if (!compiledNotebook || compiledNotebook.chapters.length === 0) return
    setUndoStack((prev) => [...prev.slice(-10), compiledNotebook])
    const newSection: CompiledSection = {
      title: 'New Study Topic',
      content: '• **Core Concept**: Enter key theoretical definition here.\n• **Mechanism**: Explain the step-by-step transformation.\n• **Implications**: High-yield takeaway for revision.',
      takeaway: 'Key takeaway summarizing the core principle.',
      layout: '2-column',
    }
    const targetChapterIdx = Math.max(0, activeSlide?.chapterIndex ?? 0)
    const nextChapters = compiledNotebook.chapters.map((ch, idx) => {
      if (idx !== targetChapterIdx) return ch
      return { ...ch, sections: [...ch.sections, newSection] }
    })
    setCompiledNotebook({
      ...compiledNotebook,
      total_notes_compiled: compiledNotebook.total_notes_compiled + 1,
      chapters: nextChapters,
    })
    setTimeout(() => {
      setActiveSlideIndex(slideList.length)
    }, 50)
  }

  // Delete current slide
  const handleDeleteSlide = (slideIndexToDelete: number) => {
    if (!compiledNotebook) return
    const target = slideList[slideIndexToDelete]
    if (!target || target.type !== 'section') return
    if (!confirm(`Delete slide "${target.title}"?`)) return

    setUndoStack((prev) => [...prev.slice(-10), compiledNotebook])
    const chIdx = target.chapterIndex!
    const sIdx = target.sectionIndex!

    const nextChapters = compiledNotebook.chapters
      .map((ch, cI) => {
        if (cI !== chIdx) return ch
        return {
          ...ch,
          sections: ch.sections.filter((_, sI) => sI !== sIdx),
        }
      })
      .filter((ch) => ch.sections.length > 0)

    setCompiledNotebook({
      ...compiledNotebook,
      chapters: nextChapters,
    })

    if (activeSlideIndex >= slideIndexToDelete && activeSlideIndex > 0) {
      setActiveSlideIndex(activeSlideIndex - 1)
    }
  }

  // Duplicate current slide
  const handleDuplicateSlide = (slideIndexToDup: number) => {
    if (!compiledNotebook) return
    const target = slideList[slideIndexToDup]
    if (!target || target.type !== 'section' || !target.section) return

    setUndoStack((prev) => [...prev.slice(-10), compiledNotebook])
    const chIdx = target.chapterIndex!
    const sIdx = target.sectionIndex!

    const duplicated: CompiledSection = {
      ...target.section,
      title: `${target.section.title} (Copy)`,
    }

    const nextChapters = compiledNotebook.chapters.map((ch, cI) => {
      if (cI !== chIdx) return ch
      const secs = [...ch.sections]
      secs.splice(sIdx + 1, 0, duplicated)
      return { ...ch, sections: secs }
    })

    setCompiledNotebook({
      ...compiledNotebook,
      total_notes_compiled: compiledNotebook.total_notes_compiled + 1,
      chapters: nextChapters,
    })
  }

  // AI Co-Pilot instruction sender
  const handleCopilotSend = async (customPrompt?: string) => {
    const promptToSend = (customPrompt || copilotInput).trim()
    if (!promptToSend || !compiledNotebook || copilotLoading) return
    if (!activeSlide || activeSlide.type !== 'section' || !activeSlide.section) {
      toast.info('Please select a topic slide to edit.')
      return
    }
    if (!activeProvider) {
      toast.info('Please connect an AI model in Settings to edit slides.')
      return
    }

    setCopilotLoading(true)
    const userMsg = { role: 'user' as const, content: promptToSend }
    const slideKey = activeSlide.id
    setCopilotHistory((h) => ({
      ...h,
      [slideKey]: [...(h[slideKey] || []), userMsg],
    }))
    setCopilotInput('')

    try {
      const res = await editSlideAI(
        activeSlide.section,
        promptToSend,
        {
          documentTitle: compiledNotebook.document_title || compiledNotebook.title,
          chapterTitle: activeSlide.chapterTitle,
          slideIndex: activeSlideIndex + 1,
          totalSlides: slideList.length,
          modelOverride: settings.ai_model !== 'auto' ? settings.ai_model : undefined,
        },
        { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'balanced' },
      )

      updateCurrentSection(res.updatedSection)

      const assistantMsg = { role: 'assistant' as const, content: res.summary }
      setCopilotHistory((h) => ({
        ...h,
        [slideKey]: [...(h[slideKey] || []), assistantMsg],
      }))
    } catch (e) {
      console.error('Slide Co-Pilot error:', e)
      const errorMsg = {
        role: 'assistant' as const,
        content: 'We couldn\'t revise this slide right now. Please try your request again.',
      }
      setCopilotHistory((h) => ({
        ...h,
        [slideKey]: [...(h[slideKey] || []), errorMsg],
      }))
    } finally {
      setCopilotLoading(false)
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
      toast.danger('We couldn\'t export your presentation PDF right now. Please try again.')
    } finally {
      setExportingPdf(false)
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
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white shadow-xs">
              <BookMarked size={14} />
              <span>Study Notes & Notebook Compiler</span>
              {notes.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10.5px] bg-teal-700 text-white">
                  {notes.length}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* ── STUDY NOTES & AI COMPILER ────────────────────────────��──────── */}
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
                            {d.title} {d.id === readerDocument?.id ? '★ (Currently Reading)' : ''}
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

      {/* ── DENIZ PRESENTATION SLIDE STUDIO & NOTEBOOK EXPORT ─────────── */}
      {showCompileModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="flex flex-col h-[94vh] w-full max-w-[1460px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            {/* Studio Header Toolbar */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3 bg-slate-50/90 dark:bg-slate-900/90 shrink-0 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-600 text-white shadow-xs">
                  <Sparkles size={16} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      Deniz Presentation Studio
                    </h3>
                    {compiledNotebook && exportLayout === 'slides' && (
                      <span className="rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2 py-0.5 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300">
                        Slide {activeSlideIndex + 1} of {slideList.length}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {activeDocument?.title} · Interactive Study Deck Builder
                  </p>
                </div>
              </div>

              {/* Center Layout Mode Switcher */}
              {compiledNotebook && (
                <div className="flex items-center gap-1 bg-slate-200/80 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold shrink-0">
                  <button
                    type="button"
                    onClick={() => setExportLayout('slides')}
                    className={clsx(
                      'px-3 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                      exportLayout === 'slides'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
                    )}
                    title="16:9 Widescreen Presentation Slides with interactive Studio"
                  >
                    <Presentation size={13} />
                    <span>Presentation Slides (16:9)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportLayout('document')}
                    className={clsx(
                      'px-3 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5',
                      exportLayout === 'document'
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200',
                    )}
                    title="Classic A4 Portrait Study Companion"
                  >
                    <FileText size={13} />
                    <span>A4 Document</span>
                  </button>
                </div>
              )}

              {/* Right Toolbar Actions */}
              <div className="flex items-center gap-2 shrink-0">
                {undoStack.length > 0 && exportLayout === 'slides' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUndo}
                    className="border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Undo last AI revision or edit"
                  >
                    <Undo2 size={13} />
                    <span>Undo</span>
                  </Button>
                )}

                {compiledNotebook && exportLayout === 'slides' && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleAddSlide}
                    className="border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Add a new topic slide to this deck"
                  >
                    <Plus size={13} />
                    <span>Add Slide</span>
                  </Button>
                )}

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
                        'text-white text-xs font-semibold transition-all shadow-xs',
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

                <button
                  onClick={() => setShowCompileModal(false)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 cursor-pointer ml-1"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Studio Main Workspace */}
            <div className="flex-1 overflow-hidden flex flex-col min-h-0">
              {compiling ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-4">
                  <div className="relative flex items-center justify-center">
                    <div className="h-16 w-16 rounded-full border-4 border-teal-200 dark:border-teal-900 border-t-teal-600 animate-spin" />
                    <Sparkles size={24} className="absolute text-teal-600 dark:text-teal-400" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                      Synthesizing Presentation Deck…
                    </h4>
                    <p className="text-xs text-slate-400 max-w-sm">
                      Deniz AI is analyzing study concepts, evaluating architecture flow diagrams, formatting KaTeX math, and structuring slides.
                    </p>
                  </div>
                </div>
              ) : compileError ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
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
                exportLayout === 'slides' ? (
                  /* ── PRESENTATION SLIDE STUDIO (3-COLUMN LAYOUT) ────────── */
                  <div className="flex-1 flex overflow-hidden min-h-0">
                    {/* Left Column: Slide Thumbnails Rail */}
                    <div className="w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-col min-h-0">
                      <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
                        <span className="uppercase tracking-wider text-[10.5px]">Slides ({slideList.length})</span>
                        <button
                          onClick={handleAddSlide}
                          className="flex items-center gap-1 text-[11px] text-teal-600 hover:text-teal-700 dark:text-teal-400 font-medium cursor-pointer"
                        >
                          <Plus size={12} /> Add
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto p-2 space-y-2">
                        {slideList.map((slide, idx) => {
                          const isActive = idx === activeSlideIndex
                          return (
                            <div
                              key={slide.id}
                              onClick={() => setActiveSlideIndex(idx)}
                              className={clsx(
                                'group relative p-2.5 rounded-xl border text-left cursor-pointer transition-all',
                                isActive
                                  ? 'bg-white dark:bg-slate-800 border-teal-500 dark:border-teal-500 shadow-xs ring-2 ring-teal-500/20'
                                  : 'bg-white/80 dark:bg-slate-850/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700',
                              )}
                            >
                              <div className="flex items-center justify-between gap-1 mb-1">
                                <span className={clsx(
                                  'text-[10px] font-bold tracking-wider',
                                  isActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400',
                                )}>
                                  {idx < 9 ? `0${idx + 1}` : idx + 1}
                                </span>
                                <div className="flex items-center gap-1">
                                  {slide.type === 'cover' ? (
                                    <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-semibold">
                                      Cover
                                    </span>
                                  ) : slide.type === 'agenda' ? (
                                    <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold">
                                      Agenda
                                    </span>
                                  ) : slide.section?.diagram || (slide.section && getCanonicalDiagramForTopic(slide.section.title, slide.section.content)) ? (
                                    <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-950/60 text-cyan-700 dark:text-cyan-300 font-semibold flex items-center gap-0.5">
                                      <Workflow size={9} /> Diagram
                                    </span>
                                  ) : (
                                    <span className="text-[9.5px] px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 font-medium">
                                      {slide.section?.layout === 'split-card' ? 'Split' : '2-Col'}
                                    </span>
                                  )}

                                  {/* Quick Delete / Duplicate Actions for Topic Slides */}
                                  {slide.type === 'section' && (
                                    <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleDuplicateSlide(idx)
                                        }}
                                        title="Duplicate slide"
                                        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                                      >
                                        <Copy size={11} />
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          handleDeleteSlide(idx)
                                        }}
                                        title="Delete slide"
                                        className="text-slate-400 hover:text-rose-500"
                                      >
                                        <Trash2 size={11} />
                                      </button>
                                    </div>
                                  )}
                                </div>
                              </div>

                              <p className={clsx(
                                'text-[11.5px] font-semibold line-clamp-2 leading-tight',
                                isActive ? 'text-slate-900 dark:text-slate-100' : 'text-slate-600 dark:text-slate-400',
                              )}>
                                {slide.title}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* Center Column: Live 16:9 Presentation Canvas */}
                    <div className="flex-1 min-w-0 p-4 sm:p-6 flex flex-col items-center justify-between bg-slate-100 dark:bg-slate-950 overflow-y-auto min-h-0">
                      {/* Canvas Controls Bar */}
                      <div className="w-full max-w-[880px] flex items-center justify-between mb-3 text-xs text-slate-500 dark:text-slate-400">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setActiveSlideIndex((i) => Math.max(0, i - 1))}
                            disabled={activeSlideIndex === 0}
                            className="p-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer disabled:cursor-not-allowed"
                            title="Previous slide"
                          >
                            <ChevronLeft size={14} />
                          </button>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            Slide {activeSlideIndex + 1} of {slideList.length}
                          </span>
                          <button
                            onClick={() => setActiveSlideIndex((i) => Math.min(slideList.length - 1, i + 1))}
                            disabled={activeSlideIndex === slideList.length - 1}
                            className="p-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-850 cursor-pointer disabled:cursor-not-allowed"
                            title="Next slide"
                          >
                            <ChevronRight size={14} />
                          </button>
                        </div>

                        {activeSlide?.chapterTitle && (
                          <span className="text-[11px] font-medium text-slate-400 truncate max-w-xs">
                            {activeSlide.chapterTitle}
                          </span>
                        )}
                      </div>

                      <div className="w-full max-w-[880px] flex-1 min-h-[420px] bg-white rounded-xl shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col p-6 sm:p-7 text-slate-800 relative shrink-0">
                        {activeSlide?.type === 'cover' ? (
                          /* Cover Slide Canvas */
                          <div className="flex-1 flex flex-col justify-between -m-6 sm:-m-7 p-7 sm:p-8 bg-gradient-to-br from-[#064e3b] via-[#065f46] to-[#047857] text-white border border-emerald-400/30 rounded-xl">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <BrandIcon variant="small" size={22} />
                                <span className="text-xs font-bold tracking-widest uppercase text-emerald-300">
                                  Deniz AI Study Deck
                                </span>
                              </div>
                              <span className="inline-flex items-center justify-center text-[10px] font-bold tracking-wider px-3.5 py-1 rounded-full bg-emerald-950/70 border border-emerald-400/40 text-emerald-200 uppercase leading-none shadow-xs">
                                Synthesis Deck
                              </span>
                            </div>

                            <div className="my-auto space-y-4">
                              <div className="space-y-1.5">
                                <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-300">
                                  Active Knowledge Synthesis
                                </span>
                                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight">
                                  {compiledNotebook.title}
                                </h1>
                                {compiledNotebook.subtitle && (
                                  <p className="text-xs sm:text-sm text-emerald-100/90 font-medium leading-relaxed">
                                    {compiledNotebook.subtitle}
                                  </p>
                                )}
                              </div>

                              {/* Centered, beautifully balanced metadata box */}
                              <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/30 p-4 backdrop-blur-xs grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] shadow-inner">
                                <div className="flex flex-col justify-center min-w-0">
                                  <span className="text-emerald-300 block text-[9px] font-extrabold uppercase tracking-wider mb-0.5">Source Book</span>
                                  <span className="font-semibold text-white truncate block">{compiledNotebook.document_title}</span>
                                </div>
                                <div className="flex flex-col justify-center min-w-0">
                                  <span className="text-emerald-300 block text-[9px] font-extrabold uppercase tracking-wider mb-0.5">Author</span>
                                  <span className="font-semibold text-white truncate block">{compiledNotebook.author || 'Textbook'}</span>
                                </div>
                                <div className="flex flex-col justify-center min-w-0">
                                  <span className="text-emerald-300 block text-[9px] font-extrabold uppercase tracking-wider mb-0.5">Scope</span>
                                  <span className="font-semibold text-white block">{compiledNotebook.total_notes_compiled} notes</span>
                                </div>
                                <div className="flex flex-col justify-center min-w-0">
                                  <span className="text-emerald-300 block text-[9px] font-extrabold uppercase tracking-wider mb-0.5">Generated</span>
                                  <span className="font-semibold text-white block">
                                    {new Date(compiledNotebook.generated_at).toLocaleDateString()}
                                  </span>
                                </div>
                              </div>

                              {/* Key Focus Themes pills with perfect text centering */}
                              {compiledNotebook.key_themes && compiledNotebook.key_themes.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                  <span className="text-[9.5px] font-extrabold uppercase tracking-wider text-emerald-200 mr-1">
                                    Key Focus Themes:
                                  </span>
                                  {compiledNotebook.key_themes.map((t, idx) => (
                                    <span
                                      key={idx}
                                      className="inline-flex items-center justify-center text-[10.5px] font-semibold px-3 py-1 rounded-md bg-emerald-950/70 border border-emerald-400/40 text-emerald-100 leading-none shadow-xs"
                                    >
                                      {t}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-3 border-t border-white/20 text-[10px] text-emerald-200">
                              <span>Deniz · Knowledge + Technology</span>
                              <span>Designed for High-Impact Retention</span>
                            </div>
                          </div>
                        ) : activeSlide?.type === 'agenda' ? (
                          /* Agenda Slide Canvas */
                          <div className="flex-1 flex flex-col justify-between">
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                              <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase text-emerald-700">
                                <BrandIcon variant="small" size={14} />
                                <span>DENIZ STUDY DECK</span>
                                <span className="text-slate-300">/</span>
                                <span>EXECUTIVE ROADMAP</span>
                              </div>
                              <span className="text-[10px] font-bold text-slate-400">SLIDE 02 / {slideList.length < 10 ? `0${slideList.length}` : slideList.length}</span>
                            </div>

                            <div className="my-auto space-y-3">
                              <h2 className="text-lg font-bold text-slate-900">Study & Revision Roadmap</h2>
                              <div className="grid grid-cols-2 gap-3">
                                {compiledNotebook.chapters.map((ch, idx) => (
                                  <div key={idx} className="p-3 rounded-lg border border-emerald-200/60 bg-emerald-50/30 space-y-1.5">
                                    <div className="text-xs font-bold text-slate-800">
                                      {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}. {ch.title}
                                    </div>
                                    <ul className="text-[11px] text-slate-600 space-y-0.5">
                                      {ch.sections.slice(0, 4).map((s, sIdx) => (
                                        <li key={sIdx} className="truncate">▸ {idx + 1}.{sIdx + 1} {s.title}</li>
                                      ))}
                                      {ch.sections.length > 4 && (
                                        <li className="text-emerald-700 text-[10px] font-medium">+ {ch.sections.length - 4} more topics</li>
                                      )}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                              <span>{compiledNotebook.document_title}</span>
                              <span>Deniz Active Presentation Deck</span>
                            </div>
                          </div>
                        ) : activeSection ? (
                          /* Topic Slide Canvas - Clean, Unified Academic Study Layout (Not disjointed cards) */
                          <div className="flex-1 min-h-0 flex flex-col justify-between">
                            {/* Slide Header Tracker */}
                            <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                              <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider uppercase text-emerald-700">
                                <BrandIcon variant="small" size={14} />
                                <span>DENIZ STUDY DECK</span>
                                <span className="text-slate-300">/</span>
                                <span>CHAPTER {(activeSlide.chapterIndex ?? 0) + 1} · {activeSlide.chapterTitle}</span>
                              </div>
                              <span className="text-[10px] font-bold text-slate-400">
                                SLIDE {activeSlideIndex + 1 < 10 ? `0${activeSlideIndex + 1}` : activeSlideIndex + 1} / {slideList.length < 10 ? `0${slideList.length}` : slideList.length}
                              </span>
                            </div>

                            {/* Slide Title with Inline Edit */}
                            <div className="my-1.5">
                              {editingTitleInline ? (
                                <input
                                  type="text"
                                  value={inlineTitleValue}
                                  onChange={(e) => setInlineTitleValue(e.target.value)}
                                  onBlur={() => {
                                    if (inlineTitleValue.trim()) {
                                      updateCurrentSection({ title: inlineTitleValue.trim() })
                                    }
                                    setEditingTitleInline(false)
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      if (inlineTitleValue.trim()) {
                                        updateCurrentSection({ title: inlineTitleValue.trim() })
                                      }
                                      setEditingTitleInline(false)
                                    }
                                  }}
                                  autoFocus
                                  className="w-full text-base sm:text-lg font-bold text-slate-900 border-b border-teal-500 bg-teal-50/50 px-1 py-0.5 focus:outline-none"
                                />
                              ) : (
                                <h2
                                  onClick={() => {
                                    setInlineTitleValue(activeSection.title)
                                    setEditingTitleInline(true)
                                  }}
                                  title="Click to edit slide title"
                                  className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight cursor-text hover:text-teal-700 transition-colors flex items-center gap-1.5 group"
                                >
                                  <span>{(activeSlide.chapterIndex ?? 0) + 1}.{(activeSlide.sectionIndex ?? 0) + 1} {activeSection.title}</span>
                                  <Edit3 size={12} className="opacity-0 group-hover:opacity-40 text-slate-400" />
                                </h2>
                              )}
                            </div>

                            {/* Main Presentation Content - Cohesive Academic Sheet without nested clunky cards */}
                            {(() => {
                              let embeddedDiagram: string | null = null
                              const cleanContent = (activeSection.content || '').replace(
                                /```(?:mermaid|flowchart|diagram)\s*\n([\s\S]*?)```/gi,
                                (_, code) => {
                                  if (!embeddedDiagram) embeddedDiagram = code.trim()
                                  return ''
                                },
                              ).trim()

                              const effectiveDiagram =
                                activeSection.diagram?.trim() ||
                                embeddedDiagram ||
                                null

                              const isSingle = !effectiveDiagram || activeSection.layout === 'single'

                              return (
                                <div className={clsx('grid gap-4 flex-1 min-h-0 items-stretch py-1', isSingle ? 'grid-cols-1' : 'grid-cols-2')}>
                                  {/* Left Column: Integrated Concept Prose */}
                                  <div className="flex flex-col min-h-0 overflow-hidden pr-1">
                                    {activeSection.objectives && activeSection.objectives.length > 0 && (
                                      <div className="mb-2.5 rounded-lg border-l-3 border-emerald-500 bg-emerald-50/50 p-2 text-emerald-900 text-[10.5px]">
                                        <div className="font-extrabold text-[8.5px] uppercase tracking-wider text-emerald-700 mb-0.5 flex items-center gap-1">
                                          <span>🎯</span>
                                          <span>LEARNING OBJECTIVES</span>
                                        </div>
                                        <ul className="list-disc pl-3.5 space-y-0.5 text-[11px] text-emerald-800">
                                          {activeSection.objectives.map((obj, i) => (
                                            <li key={i}>{obj}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}

                                    <div className="text-[12.5px] leading-relaxed text-slate-700 overflow-y-auto space-y-2 flex-1">
                                      <FormattedMessage content={cleanContent || activeSection.content} />
                                    </div>

                                    {activeSection.self_assessment && activeSection.self_assessment.length > 0 && (
                                      <div className="mt-2.5 rounded-lg border-l-3 border-emerald-600 bg-emerald-50/40 p-2 text-[10.5px]">
                                        <div className="font-extrabold text-[8.5px] uppercase tracking-wider text-emerald-700 mb-0.5 flex items-center gap-1">
                                          <span>❓</span>
                                          <span>ACTIVE RECALL & SELF-ASSESSMENT</span>
                                        </div>
                                        <ul className="list-disc pl-3.5 space-y-0.5 text-emerald-950 text-[11px]">
                                          {activeSection.self_assessment.map((q, idx) => (
                                            <li key={idx}>{q}</li>
                                          ))}
                                        </ul>
                                      </div>
                                    )}
                                  </div>

                                  {/* Right Column: Visual Architectural Workspace (when diagram exists) */}
                                  {effectiveDiagram && (
                                    <div className="pl-4 border-l border-slate-200/80 flex flex-col justify-between overflow-hidden min-h-0">
                                      <div className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-700 mb-1 flex items-center justify-between shrink-0">
                                        <div className="flex items-center gap-1">
                                          <span>📐</span>
                                          <span>SYSTEM ARCHITECTURE & VECTOR FLOW</span>
                                        </div>
                                        <button
                                          onClick={() => setStudioTab('inspector')}
                                          className="text-[9.5px] text-teal-600 hover:text-teal-700 font-semibold cursor-pointer"
                                          title="Customize or edit diagram syntax"
                                        >
                                          Edit Diagram
                                        </button>
                                      </div>

                                      <div
                                        className="relative flex-1 min-h-0 w-full overflow-hidden flex items-center justify-center p-2 rounded-lg bg-slate-50/60 border border-slate-100"
                                        dangerouslySetInnerHTML={{
                                          __html: renderDiagramSvg(effectiveDiagram, { fit: true }),
                                        }}
                                      />
                                    </div>
                                  )}
                                </div>
                              )
                            })()}

                            {/* Bottom Banner: Key Takeaway */}
                            {activeSection.takeaway && (
                              <div
                                onClick={() => {
                                  setInlineTakeawayValue(activeSection.takeaway || '')
                                  setEditingTakeawayInline(true)
                                }}
                                className="mt-2.5 rounded-lg border-l-4 border-emerald-600 bg-emerald-50/60 p-2.5 text-[11px] text-slate-800 cursor-text hover:bg-emerald-50 transition-colors"
                              >
                                {editingTakeawayInline ? (
                                  <input
                                    type="text"
                                    value={inlineTakeawayValue}
                                    onChange={(e) => setInlineTakeawayValue(e.target.value)}
                                    onBlur={() => {
                                      updateCurrentSection({ takeaway: inlineTakeawayValue })
                                      setEditingTakeawayInline(false)
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        updateCurrentSection({ takeaway: inlineTakeawayValue })
                                        setEditingTakeawayInline(false)
                                      }
                                    }}
                                    autoFocus
                                    className="w-full text-[11px] bg-white border border-teal-400 rounded px-1.5 py-0.5 focus:outline-none"
                                  />
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-extrabold text-[9px] uppercase tracking-wider text-emerald-700 shrink-0">
                                      ⚡ KEY TAKEAWAY:
                                    </span>
                                    <span className="truncate">{activeSection.takeaway}</span>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Slide Footer */}
                            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-[10px] text-slate-400">
                              <span>
                                {activeSection.source_pages && activeSection.source_pages.length > 0
                                  ? `${compiledNotebook.document_title} · Source: p. ${activeSection.source_pages.join(', ')}`
                                  : compiledNotebook.document_title}
                              </span>
                              <span>Deniz Active Study Deck</span>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Navigation Tip */}
                      <span className="text-[10px] text-slate-400 mt-2">
                        Click on title or takeaway to edit inline · Use ◀ / ▶ arrows or thumbnail strip to navigate
                      </span>
                    </div>

                    {/* Right Column: AI Co-Pilot & Slide Inspector */}
                    <div className="w-80 shrink-0 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-0">
                      {/* Tab Header */}
                      <div className="flex items-center border-b border-slate-200 dark:border-slate-800 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setStudioTab('copilot')}
                          className={clsx(
                            'flex-1 py-2.5 text-center transition-colors flex items-center justify-center gap-1.5 cursor-pointer',
                            studioTab === 'copilot'
                              ? 'text-teal-600 dark:text-teal-400 border-b-2 border-teal-600 dark:border-teal-400 bg-teal-50/40 dark:bg-teal-950/20'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
                          )}
                        >
                          <Sparkles size={13} />
                          <span>AI Co-Pilot</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setStudioTab('inspector')}
                          className={clsx(
                            'flex-1 py-2.5 text-center transition-colors flex items-center justify-center gap-1.5 cursor-pointer',
                            studioTab === 'inspector'
                              ? 'text-teal-600 dark:text-teal-400 border-b-2 border-teal-600 dark:border-teal-400 bg-teal-50/40 dark:bg-teal-950/20'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200',
                          )}
                        >
                          <Sliders size={13} />
                          <span>Inspector</span>
                        </button>
                      </div>

                      {/* Tab Content */}
                      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 min-h-0">
                        {studioTab === 'copilot' ? (
                          /* AI Co-Pilot Chat View */
                          <div className="flex flex-col h-full space-y-3">
                            {/* Slide Focus Banner */}
                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 text-xs">
                              <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 uppercase tracking-wider block">
                                Focus Slide
                              </span>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {activeSlide?.title}
                              </p>
                            </div>

                            {/* Quick Action Accelerator Chips */}
                            {activeSlide?.type === 'section' && (
                              <div className="space-y-1.5">
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                                  Quick Actions
                                </span>
                                <div className="flex flex-wrap gap-1">
                                  <button
                                    onClick={() => handleCopilotSend("Analyze this topic and generate a clear 3-to-4 node Mermaid flowchart in the diagram field showing the architectural flow or sequence.")}
                                    disabled={copilotLoading}
                                    className="px-2 py-1 rounded-md text-[10.5px] font-medium bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 cursor-pointer disabled:opacity-50"
                                  >
                                    📐 Add Diagram
                                  </button>
                                  <button
                                    onClick={() => handleCopilotSend("Rewrite the bullet points to be more punchy, concise, and high-impact for presentation slides. Maximum 3-4 points.")}
                                    disabled={copilotLoading}
                                    className="px-2 py-1 rounded-md text-[10.5px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
                                  >
                                    ⚡ Punchy & Short
                                  </button>
                                  <button
                                    onClick={() => handleCopilotSend("Restructure this slide into a comparative analysis between the two main opposing concepts or paradigms. Set layout to split-card.")}
                                    disabled={copilotLoading}
                                    className="px-2 py-1 rounded-md text-[10.5px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
                                  >
                                    ⚖️ Comparison
                                  </button>
                                  <button
                                    onClick={() => handleCopilotSend("Add a concrete, intuitive real-world or numerical example that demonstrates the principle clearly.")}
                                    disabled={copilotLoading}
                                    className="px-2 py-1 rounded-md text-[10.5px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 cursor-pointer disabled:opacity-50"
                                  >
                                    ➕ Concrete Example
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Chat Conversation History for Active Slide */}
                            <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[140px] text-xs">
                              {activeSlide && copilotHistory[activeSlide.id]?.length ? (
                                copilotHistory[activeSlide.id].map((msg, i) => (
                                  <div
                                    key={i}
                                    className={clsx(
                                      'p-2.5 rounded-lg leading-relaxed',
                                      msg.role === 'user'
                                        ? 'bg-teal-600 text-white ml-3 rounded-br-none'
                                        : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 mr-3 rounded-bl-none border border-slate-200 dark:border-slate-700',
                                    )}
                                  >
                                    <p className="text-[10px] font-bold opacity-60 mb-0.5 uppercase tracking-wider">
                                      {msg.role === 'user' ? 'You' : 'Deniz Co-Pilot'}
                                    </p>
                                    <p>{msg.content}</p>
                                  </div>
                                ))
                              ) : (
                                <div className="text-center py-6 text-slate-400 space-y-1">
                                  <Sparkles size={18} className="mx-auto text-teal-500 opacity-60" />
                                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                                    Slide Co-Pilot is Ready
                                  </p>
                                  <p className="text-[10.5px] text-slate-400 max-w-[200px] mx-auto">
                                    Ask the AI to generate a diagram, simplify explanations, or change layout.
                                  </p>
                                </div>
                              )}
                              {copilotLoading && (
                                <div className="p-2.5 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800 flex items-center gap-2 text-xs">
                                  <Loader2 size={13} className="animate-spin text-teal-600" />
                                  <span>Deniz AI is revising slide…</span>
                                </div>
                              )}
                            </div>

                            {/* Chat Input Bar */}
                            {activeSlide?.type === 'section' && (
                              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={copilotInput}
                                  onChange={(e) => setCopilotInput(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleCopilotSend()
                                  }}
                                  placeholder="Instruct AI (e.g. 'Add a diagram showing Q, K, V')"
                                  disabled={copilotLoading}
                                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600/30 dark:text-slate-100"
                                />
                                <Button
                                  size="sm"
                                  onClick={() => handleCopilotSend()}
                                  disabled={!copilotInput.trim() || copilotLoading}
                                  className="h-8 w-8 p-0 bg-teal-600 hover:bg-teal-700 text-white shrink-0"
                                >
                                  {copilotLoading ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                                </Button>
                              </div>
                            )}
                          </div>
                        ) : activeSection ? (
                          /* Manual Slide Inspector View */
                          <div className="space-y-3.5 text-xs">
                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Slide Title
                              </label>
                              <input
                                type="text"
                                value={activeSection.title}
                                onChange={(e) => updateCurrentSection({ title: e.target.value })}
                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-teal-500"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Slide Layout
                              </label>
                              <select
                                value={activeSection.layout || '2-column'}
                                onChange={(e) =>
                                  updateCurrentSection({
                                    layout: e.target.value as '2-column' | 'single' | 'split-card' | 'hero-math',
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs dark:text-slate-100 focus:outline-none"
                              >
                                <option value="2-column">2-Column (Principles + Visual)</option>
                                <option value="split-card">Split-Card (Balanced Editorial)</option>
                                <option value="hero-math">Hero Math Focus</option>
                                <option value="single">Single Card (Full Width)</option>
                              </select>
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Core Content (Markdown & KaTeX)
                              </label>
                              <textarea
                                value={activeSection.content}
                                onChange={(e) => updateCurrentSection({ content: e.target.value })}
                                rows={6}
                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono dark:text-slate-100 focus:outline-none leading-relaxed"
                              />
                            </div>

                            <div>
                              <div className="flex items-center justify-between mb-1">
                                <label className="font-semibold text-slate-700 dark:text-slate-300">
                                  Mermaid Vector Diagram
                                </label>
                                {activeSection.diagram && (
                                  <button
                                    onClick={() => updateCurrentSection({ diagram: undefined })}
                                    className="text-[10px] text-rose-500 hover:text-rose-600"
                                  >
                                    Remove
                                  </button>
                                )}
                              </div>
                              <textarea
                                value={activeSection.diagram || ''}
                                onChange={(e) => updateCurrentSection({ diagram: e.target.value || undefined })}
                                placeholder={"graph LR\n  A[Input] --> B[Transform]\n  B --> C[Output]"}
                                rows={4}
                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-mono dark:text-slate-100 focus:outline-none leading-relaxed"
                              />
                            </div>

                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Key Takeaway Banner
                              </label>
                              <textarea
                                value={activeSection.takeaway || ''}
                                onChange={(e) => updateCurrentSection({ takeaway: e.target.value })}
                                rows={2}
                                className="w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs dark:text-slate-100 focus:outline-none leading-relaxed"
                              />
                            </div>
                          </div>
                        ) : (
                          <p className="text-xs text-slate-400 py-6 text-center">
                            Select a topic slide to inspect properties.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  /* ── CLASSIC A4 PORTRAIT DOCUMENT VIEW ──────────────────── */
                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    <div className="space-y-6 max-w-3xl mx-auto">
                      {/* Continuous Academic Learning Document Sheet */}
                      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-md p-7 sm:p-11 space-y-9 text-slate-800 dark:text-slate-200">
                        {/* Masthead Header */}
                        <div className="border-b border-slate-200 dark:border-slate-800 pb-6 space-y-3">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <BrandIcon variant="small" size={20} />
                              <span className="text-[10px] font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-400">
                                Deniz AI Study Companion
                              </span>
                            </div>
                            <span className="inline-flex items-center justify-center text-[10px] font-bold px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 leading-none">
                              Academic Edition
                            </span>
                          </div>

                          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight leading-tight">
                            {compiledNotebook.title}
                          </h1>

                          {compiledNotebook.subtitle && (
                            <p className="text-sm text-slate-600 dark:text-slate-400 italic leading-relaxed">
                              {compiledNotebook.subtitle}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              Book: {compiledNotebook.document_title}
                            </span>
                            {compiledNotebook.author && (
                              <>
                                <span>·</span>
                                <span>Author: {compiledNotebook.author}</span>
                              </>
                            )}
                            <span>·</span>
                            <span>{compiledNotebook.total_notes_compiled} notes synthesized across {compiledNotebook.chapters.length} chapter{compiledNotebook.chapters.length === 1 ? '' : 's'}</span>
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

                        {/* Chapters & Content Flow (Continuous Academic Document) */}
                        <div className="space-y-10">
                          {compiledNotebook.chapters.map((ch, chIdx) => (
                            <section key={chIdx} className="space-y-6 pt-2">
                              {/* Chapter Opener */}
                              <div className="border-b-2 border-emerald-600/30 dark:border-emerald-500/30 pb-3">
                                <div className="text-[10.5px] font-extrabold uppercase tracking-widest text-emerald-700 dark:text-emerald-400 mb-1">
                                  Chapter {chIdx + 1 < 10 ? `0${chIdx + 1}` : chIdx + 1}
                                </div>
                                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
                                  {ch.title}
                                </h2>
                                {ch.summary && (
                                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1.5 italic leading-relaxed">
                                    "{ch.summary}"
                                  </p>
                                )}
                              </div>

                              {/* Chapter Sections */}
                              <div className="space-y-8 pl-0 sm:pl-2">
                                {ch.sections.map((sec, sIdx) => (
                                  <article key={sIdx} className="space-y-3">
                                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                      <h3 className="text-[14px] font-bold text-slate-900 dark:text-slate-100">
                                        {chIdx + 1}.{sIdx + 1} {sec.title}
                                      </h3>
                                      {sec.source_pages && sec.source_pages.length > 0 && (
                                        <span className="text-[10.5px] font-medium text-slate-400">
                                          Source: p. {sec.source_pages.join(', ')}
                                        </span>
                                      )}
                                    </div>

                                    {(() => {
                                      let embeddedDiagram: string | null = null
                                      const cleanContent = (sec.content || '').replace(
                                        /```(?:mermaid|flowchart|diagram)\s*\n([\s\S]*?)```/gi,
                                        (_, code) => {
                                          if (!embeddedDiagram) embeddedDiagram = code.trim()
                                          return ''
                                        },
                                      ).trim()

                                      const diagramCode =
                                        sec.diagram?.trim() ||
                                        embeddedDiagram ||
                                        null

                                      return (
                                        <>
                                          {sec.objectives && sec.objectives.length > 0 && (
                                            <div className="my-2.5 rounded-lg border-l-3 border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20 px-3.5 py-2 text-emerald-950 dark:text-emerald-200 text-xs">
                                              <div className="font-extrabold text-[9px] uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1 flex items-center gap-1">
                                                <span>🎯</span>
                                                <span>LEARNING OBJECTIVES</span>
                                              </div>
                                              <ul className="list-disc pl-4 space-y-0.5 text-[11.5px] text-emerald-900 dark:text-emerald-300">
                                                {sec.objectives.map((obj, i) => (
                                                  <li key={i}>{obj}</li>
                                                ))}
                                              </ul>
                                            </div>
                                          )}

                                          <div className="text-[13px] leading-relaxed text-slate-700 dark:text-slate-200 space-y-2">
                                            <FormattedMessage content={cleanContent || sec.content} />
                                          </div>

                                          {diagramCode ? (
                                            <figure className="my-4 p-3 rounded-xl bg-slate-50/70 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 overflow-hidden">
                                              <div
                                                className="overflow-x-auto flex justify-center py-2"
                                                dangerouslySetInnerHTML={{ __html: renderDiagramSvg(diagramCode, { maxHeight: 260 }) }}
                                              />
                                              <figcaption className="text-center text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200/50 dark:border-slate-700/50">
                                                Figure {chIdx + 1}.{sIdx + 1} · Architectural & Flow Schematic
                                              </figcaption>
                                            </figure>
                                          ) : null}

                                          {sec.self_assessment && sec.self_assessment.length > 0 && (
                                            <div className="my-3 rounded-lg border border-slate-200 dark:border-slate-800 border-l-4 border-l-slate-400 dark:border-l-slate-600 bg-slate-50/70 dark:bg-slate-850/40 px-3.5 py-2.5 text-xs">
                                              <div className="font-extrabold text-[9px] uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5 flex items-center gap-1">
                                                <span>❓</span>
                                                <span>ACTIVE RECALL &amp; SELF-ASSESSMENT</span>
                                              </div>
                                              <ol className="list-decimal pl-4 space-y-1 text-[11.5px] text-slate-800 dark:text-slate-200">
                                                {sec.self_assessment.map((q, idx) => (
                                                  <li key={idx}>{q}</li>
                                                ))}
                                              </ol>
                                            </div>
                                          )}
                                        </>
                                      )
                                    })()}

                                    {sec.takeaway && (
                                      <div className="mt-2.5 rounded-lg border-l-4 border-slate-900 dark:border-slate-100 bg-slate-50 dark:bg-slate-800/60 px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100">
                                        <span className="font-extrabold text-[10px] uppercase tracking-wider text-slate-900 dark:text-slate-100 block mb-0.5">
                                          ⚡ High-Yield Takeaway
                                        </span>
                                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                                          {sec.takeaway}
                                        </div>
                                      </div>
                                    )}
                                  </article>
                                ))}
                              </div>
                            </section>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

