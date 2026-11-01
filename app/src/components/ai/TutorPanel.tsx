// AI Tutor panel (spec §12-13): contextual side panel with conversation,
// context chips, quick actions, and follow-up suggestions.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { AIContext } from '../../types'
import { useAI } from '../../stores/useAI'
import { useReader } from '../../stores/useReader'
import { useApp } from '../../stores/useApp'
import { askAI, generateStudyNote } from '../../lib/ai'
import { SELECTABLE_AI_MODELS } from '../../lib/ai/providers'
import { retrieveContext } from '../../lib/retrieval'
import { saveGeneratedNote } from '../../lib/notes'
import { recordQuestionAsked } from '../../lib/learning'
import { useNotes } from '../../stores/useNotes'
import {
  X,
  Loader2,
  ChevronDown,
  RotateCcw,
  History,
  BookMarked,
  Check,
  Maximize2,
  Minimize2,
  Volume2,
  Square,
  Pause,
  Play,
  ArrowDown,
  Copy,
  ThumbsUp,
  ThumbsDown,
  RefreshCw,
  Sparkles,
  ArrowUp,
  BookmarkPlus,
} from 'lucide-react'
import { clsx } from 'clsx'
import { BrandIcon } from '../ui/BrandIcon'
import { FormattedMessage } from './FormattedMessage'
import { trackAiTutorQuery } from '../../lib/telemetry'
import { speechService, SPEECH_RATES } from '../../lib/speech'

const QUICK_ACTIONS = [
  'Explain this simply',
  '/note summarize this',
  'Why is this true?',
  'Give me an example',
  "What is the author trying to say?",
  'Quiz me on this',
]

const SAVE_INTENT_PATTERN =
  /(?:(?:and\s+)?(?:please\s+)?(?:save|add|put|store|keep|copy)\s+(?:this|that|it|the\s+result|the\s+summary|the\s+explanation|the\s+answer)?\s*(?:in|into|to)\s*(?:my\s+)?(?:notes?|notebook)|(?:and\s+)?(?:make|take)\s+a\s+note\s*(?:of\s+(?:this|it|that))?(?:\s+(?:in|into|to)\s*(?:my\s+)?(?:notes?|notebook))?|(?:and\s+)?note\s+(?:this|that|it)\s*(?:down)?(?:\s+(?:in|into|to)\s*(?:my\s+)?(?:notes?|notebook))?|save\s+as\s+(?:a\s+)?note)/i

const STANDALONE_SAVE_PATTERN =
  /^\s*(?:please\s+)?(?:save|add|put|store|keep|copy)\s*(?:this|that|it|the\s+above|the\s+previous|the\s+last\s+(?:response|message|answer))?\s*(?:in|into|to)?\s*(?:my\s+)?(?:notes?|notebook)(?:\s+please)?\.?\s*$/i

const STANDALONE_NOTE_PATTERN =
  /^\s*(?:(?:make|take)\s+a\s+note(?:\s+(?:of\s+this|of\s+that|of\s+it))?|note\s+(?:this|that|it)\s*(?:down)?|save\s+as\s+(?:a\s+)?note)(?:\s+(?:in|into|to)\s*(?:my\s+)?(?:notes?|notebook))?\.?\s*$/i

function cleanNoteContent(content: string): string {
  let cleaned = content.trim()
  // Strip introductory assistant greetings
  cleaned = cleaned.replace(
    /^(?:(?:Certainly!|Certainly,|Sure!|Sure,|Of course!|Of course,|Great question!|Here is|Here's|I'd be happy to explain)[^\n]*\n+)+/i,
    '',
  )
  // Strip trailing polite sign-offs
  cleaned = cleaned.replace(
    /\n+(?:(?:Hope this helps!|Let me know if you (?:have|need)|Feel free to ask)[^\n]*\s*)+$/i,
    '',
  )
  return cleaned.trim() || content.trim()
}

function deriveNoteTitle(content: string, fallbackQuery?: string): string {
  // 1. Look for markdown header # Title or ## Title or ### Title
  const headingMatch = content.match(/^#{1,3}\s+(.+)$/m)
  if (headingMatch && headingMatch[1].trim()) {
    return headingMatch[1].replace(/📝\s*Study Note:\s*/i, '').trim().slice(0, 80)
  }
  // 2. Look for **Title** on the first line
  const boldMatch = content.match(/^\*\*([^*]+)\*\*/m)
  if (boldMatch && boldMatch[1].trim().length > 3 && boldMatch[1].trim().length < 80) {
    return boldMatch[1].trim()
  }
  // 3. Fallback from query if query is a clear topic
  if (fallbackQuery) {
    const cleanedQuery = fallbackQuery
      .replace(/^(?:explain|what is|how does|summarize|tell me about|can you explain)\s+/i, '')
      .replace(/(?:and\s+)?(?:save|add)\s+(?:this\s+)?to\s+(?:my\s+)?notebook.*$/i, '')
      .replace(/[?.!]+$/, '')
      .trim()
    if (cleanedQuery.length > 3 && cleanedQuery.length < 80) {
      return cleanedQuery.charAt(0).toUpperCase() + cleanedQuery.slice(1)
    }
  }
  // 4. First line cleaned
  const firstLine = content.split('\n').find((l) => l.trim().length > 0) || ''
  const sanitized = firstLine.replace(/[*#>`]/g, '').trim().slice(0, 60)
  return sanitized || 'AI Study Note'
}

export function TutorPanel({
  onClose,
  onToggleFullscreen,
  isFullscreen,
}: {
  onClose: () => void
  onToggleFullscreen?: () => void
  isFullscreen?: boolean
}) {
  const document = useReader((s) => s.document)
  const currentSectionId = useReader((s) => s.currentSectionId)
  const pageNumber = useReader((s) => s.currentPage)
  const selectedTextForTutor = useReader((s) => s.selectedTextForTutor)
  const focusTutorTrigger = useReader((s) => s.focusTutorTrigger)
  const setSelectedTextForTutor = useReader((s) => s.setSelectedTextForTutor)
  const {
    activeProvider,
    messages,
    conversations,
    activeConversationId,
    activeDocumentId,
    addMessage,
    openConversation,
    openBookConversation,
    startNewBookConversation,
    thinking,
    setThinking,
  } = useTutorState()
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const [input, setInput] = useState('')
  const [contextText, setContextText] = useState('')
  const [selectedText, setSelectedText] = useState<string | null>(null)
  const [showContext, setShowContext] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const [thinkingPhase, setThinkingPhase] = useState<'retrieving' | 'answering' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null)
  const [isPaused, setIsPaused] = useState<boolean>(false)
  const [speechRate, setSpeechRate] = useState<number>(() => speechService.getRate())
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
  const [savedNoteMsgIds, setSavedNoteMsgIds] = useState<Record<string, boolean>>({})
  const [feedbackByMsg, setFeedbackByMsg] = useState<Record<string, 'up' | 'down'>>({})
  const [showModelMenu, setShowModelMenu] = useState(false)
  const modelMenuRef = useRef<HTMLDivElement>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const [showScrollBottom, setShowScrollBottom] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const currentModelInfo =
    SELECTABLE_AI_MODELS.find((m) => m.id === (settings.ai_model || 'auto')) || SELECTABLE_AI_MODELS[0]

  useEffect(() => {
    if (!showModelMenu) return
    const handleClickOutside = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setShowModelMenu(false)
      }
    }
    window.addEventListener('mousedown', handleClickOutside)
    return () => window.removeEventListener('mousedown', handleClickOutside)
  }, [showModelMenu])

  const handleCopyMessage = useCallback(async (id: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content)
      setCopiedMsgId(id)
      setTimeout(() => {
        setCopiedMsgId((prev) => (prev === id ? null : prev))
      }, 2000)
    } catch (err) {
      console.warn('Clipboard copy failed:', err)
    }
  }, [])

  const handleSaveMessageAsNote = useCallback(
    async (msgId: string, content: string) => {
      if (!document || savedNoteMsgIds[msgId]) return
      try {
        const rawTitle = deriveNoteTitle(content)
        const cleanedBody = cleanNoteContent(content)
        const sec = useReader.getState().sections.find((s) => s.id === currentSectionId)
        await saveGeneratedNote({
          documentId: document.id,
          title: rawTitle,
          content: cleanedBody,
          pageNumber: pageNumber || document.last_page,
          chapterTitle: sec?.title,
          tags: ['chat-note'],
        })
        await useNotes.getState().loadNotes(document.id)
        setSavedNoteMsgIds((prev) => ({ ...prev, [msgId]: true }))
      } catch (err) {
        console.warn('Save message as note failed:', err)
      }
    },
    [document, currentSectionId, pageNumber, savedNoteMsgIds],
  )

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: scrollContainerRef.current.scrollHeight,
        behavior,
      })
    } else {
      endRef.current?.scrollIntoView({ behavior })
    }
  }, [])

  const handleScroll = useCallback(() => {
    const el = scrollContainerRef.current
    if (!el) return
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBottom(distanceFromBottom > 80)
  }, [])

  // Listen to speech synthesis state updates
  useEffect(() => {
    const unsubscribe = speechService.subscribe((state) => {
      setSpeakingMsgId(state.activeId)
      setIsPaused(state.isPaused)
      setSpeechRate(state.rate)
    })
    return () => {
      unsubscribe()
      speechService.stop()
    }
  }, [])

  const cycleSpeechRate = () => {
    const rates = SPEECH_RATES
    const current = speechService.getRate()
    const idx = rates.indexOf(current as (typeof SPEECH_RATES)[number])
    const next = idx === -1 || idx === rates.length - 1 ? rates[0] : rates[idx + 1]
    speechService.setRate(next)
  }

  // Sync selected text when passed from reader selection ("Ask Deniz")
  useEffect(() => {
    if (selectedTextForTutor) {
      setSelectedText(selectedTextForTutor)
    }
  }, [selectedTextForTutor])

  // Focus textarea when user clicks "Ask Deniz"
  useEffect(() => {
    if (focusTutorTrigger > 0) {
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus()
          const len = textareaRef.current.value.length
          textareaRef.current.setSelectionRange(len, len)
        }
      }, 100)
      return () => clearTimeout(timer)
    }
  }, [focusTutorTrigger])

  // Automatically load or create the dedicated local discussion for the active book
  useEffect(() => {
    if (document?.id) {
      void openBookConversation(document.id, document.title)
    }
  }, [document?.id, document?.title, openBookConversation])

  // Always show the last message when opening or switching conversations
  const prevConvIdRef = useRef<string | null>(null)
  useEffect(() => {
    if (activeConversationId !== prevConvIdRef.current) {
      prevConvIdRef.current = activeConversationId
      scrollToBottom('auto')
      const timer = setTimeout(() => scrollToBottom('auto'), 50)
      return () => clearTimeout(timer)
    }
  }, [activeConversationId, scrollToBottom])

  // Auto-scroll when messages update or load
  const prevMsgCountRef = useRef(0)
  useEffect(() => {
    if (messages.length === 0) return
    const el = scrollContainerRef.current
    if (prevMsgCountRef.current === 0 && messages.length > 0) {
      prevMsgCountRef.current = messages.length
      scrollToBottom('auto')
      const timer = setTimeout(() => scrollToBottom('auto'), 60)
      return () => clearTimeout(timer)
    }
    prevMsgCountRef.current = messages.length
    if (!el) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' })
      return
    }
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight
    if (distanceFromBottom < 160 || thinking) {
      scrollToBottom('smooth')
    }
  }, [messages, thinking, scrollToBottom])

  const ask = async (question: string) => {
    const trimmed = question.trim()
    if (!trimmed || thinking) return
    if (!activeProvider || !document) {
      setError('To chat with Deniz, please connect an AI model in Settings.')
      return
    }
    setError(null)

    // 1. Explicit /note command
    const isExplicitNote = /^\s*\/note(?:\s+([\s\S]*))?$/i.test(trimmed)
    const noteInstructionMatch = trimmed.match(/^\s*\/note(?:\s+([\s\S]*))?$/i)
    let rawNoteInstruction = noteInstructionMatch?.[1]?.trim() ?? ''

    // Ensure we are tied to this book's conversation in local SQLite
    let convId = activeConversationId
    if (!convId || activeDocumentId !== document.id) {
      await openBookConversation(document.id, document.title)
      convId = useAI.getState().activeConversationId
    }
    if (!convId) convId = crypto.randomUUID()

    // 2. Standalone save request for previous message (e.g. "save to notebook", "add this to notes", "note this down")
    const isStandaloneSave =
      STANDALONE_SAVE_PATTERN.test(trimmed) || STANDALONE_NOTE_PATTERN.test(trimmed)

    if (isStandaloneSave) {
      const lastAssistantMsg = [...messages].reverse().find((m) => m.role === 'assistant')
      if (lastAssistantMsg) {
        setInput('')
        // Post user request turn immediately
        await addMessage({
          conversation_id: convId,
          role: 'user',
          content: trimmed,
        })
        const title = deriveNoteTitle(lastAssistantMsg.content)
        const cleanedBody = cleanNoteContent(lastAssistantMsg.content)
        const sec = useReader.getState().sections.find((s) => s.id === currentSectionId)
        const note = await saveGeneratedNote({
          documentId: document.id,
          title,
          content: cleanedBody,
          pageNumber: pageNumber || document.last_page,
          chapterTitle: sec?.title,
          tags: ['chat-note'],
        })
        await useNotes.getState().loadNotes(document.id)
        setSavedNoteMsgIds((prev) => ({ ...prev, [lastAssistantMsg.id]: true }))

        await addMessage({
          conversation_id: convId,
          role: 'assistant',
          content: `📝 **Saved to Notebook!**\n\nI have saved "**${title}**" to your study notebook for *${document.title}*. You can review and compile it at any time in Notebooks.`,
          context_json: JSON.stringify({
            is_note: true,
            note_id: note.id,
            document_id: document.id,
            note_title: title,
          }),
        })
        return
      } else if (!selectedText) {
        await addMessage({
          conversation_id: convId,
          role: 'assistant',
          content:
            '📝 **Save to Notebook:**\n\n' +
            '• **To save an explanation:** Ask a question first, then say `save to notebook` (or click the **Save Note** button under the reply).\n' +
            '• **To note from reading:** Highlight any text in the reader, then type `save to notebook` or `/note`.\n' +
            '• **Direct command:** Type `/note summarize [concept]` at any time.',
        })
        return
      }
    }

    // 3. Combined question + save intent: e.g. "explain X and save it to my notebook"
    const hasSaveIntent = SAVE_INTENT_PATTERN.test(trimmed)
    const isNoteCommand = isExplicitNote || hasSaveIntent || (isStandaloneSave && !!selectedText)

    if (hasSaveIntent && !isExplicitNote) {
      rawNoteInstruction = trimmed
        .replace(SAVE_INTENT_PATTERN, '')
        .replace(/[,.]\s*$/, '')
        .trim() || trimmed
    }

    trackAiTutorQuery(activeProvider?.name || 'unknown', activeProvider?.model || 'auto', isNoteCommand ? 'explain' : 'custom')

    // Scenario C fallback: no selection, no instruction, and no document context
    if (isNoteCommand && !rawNoteInstruction && !selectedText && !document) {
      await addMessage({
        conversation_id: convId,
        role: 'assistant',
        content:
          '📝 **How to use `/note`:**\n\n' +
          '• **With text selected:** Highlight any sentence or passage in the reader, then type `/note` (or `/note [instruction]`).\n' +
          '• **Without selection:** Type `/note summarize the key concepts on this page`.\n\n' +
          'All notes are automatically saved to your **Notebook** for this book!',
      })
      return
    }

    // Immediate responsiveness: clear input, post user message immediately
    setInput('')
    const currentSelection = selectedText
    setSelectedText(null)
    setSelectedTextForTutor(null)
    setThinking(true)
    setThinkingPhase('retrieving')

    const section = document ? currentSection() : undefined

    let aiContext: AIContext | undefined
    try {
      // When taking a note (/note), scope to the current page if no selection was made.
      // For general chat questions, leave pageNumber undefined so it is not page-restricted.
      const notePage = (isNoteCommand || currentSelection) ? (pageNumber || document.last_page) : undefined
      const ctx = await retrieveContext({
        documentId: document.id,
        pageNumber: notePage,
        selectedText: currentSelection ?? undefined,
        query: rawNoteInstruction || trimmed,
        maxChunks: 6,
      })

      aiContext = {
        document_id: document.id,
        page_number: notePage,
        selected_text: currentSelection ?? undefined,
        section_title: currentSelection ? section?.title : undefined,
        chunks: ctx.chunks,
      }
      setContextText(describeContext(aiContext))
    } catch (retrieveErr) {
      console.warn('Context retrieval notice:', retrieveErr)
    }

    // Capture prior history BEFORE adding the current message
    const priorHistory = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }))

    await addMessage({
      conversation_id: convId,
      role: 'user',
      content: trimmed,
      context_json: aiContext ? JSON.stringify(aiContext) : undefined,
    })

    if (document) {
      void recordQuestionAsked(document.id, pageNumber || document.last_page, trimmed)
    }

    setThinkingPhase('answering')

    try {
      if (isNoteCommand) {
        // Build optimal instruction for note generation (cognitive anchoring, analogies, not bulky)
        let finalInstruction = rawNoteInstruction
        if (!finalInstruction) {
          if (currentSelection) {
            finalInstruction =
              'Distill this selection into an exceptional, thorough study note with an intuitive analogy, core mechanism, minimal code or concrete example if applicable, common pitfall, and memorable takeaway. Retain all key mechanics without omitting important details.'
          } else {
            finalInstruction =
              'Distill the key concept from this page into an exceptional, thorough study note with an intuitive analogy, core mechanism, minimal code or concrete example if applicable, common pitfall, and memorable takeaway. Retain all key mechanics without omitting important details.'
          }
        }

        const noteData = await generateStudyNote(
          {
            instruction: finalInstruction,
            context: aiContext,
            modelOverride: settings.ai_model !== 'auto' ? settings.ai_model : undefined,
          },
          { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'balanced' },
        )

        const savedNote = await saveGeneratedNote({
          documentId: document.id,
          title: noteData.title,
          content: noteData.content,
          userInstruction: rawNoteInstruction || undefined,
          selectedText: currentSelection || undefined,
          pageNumber: pageNumber || document.last_page,
          chapterTitle: section?.title,
          tags: noteData.tags,
        })

        // Refresh notes in the store so Notebooks page immediately reflects the new note
        await useNotes.getState().loadNotes(document.id)

        const takeawayMd = noteData.key_takeaway
          ? `\n\n> 💡 **Key Takeaway:** ${noteData.key_takeaway}`
          : ''
        const tagsMd =
          noteData.tags && noteData.tags.length > 0
            ? `\n\n**Tags:** ` + noteData.tags.map((t) => `\`#${t.replace(/^#/, '')}\``).join(' ')
            : ''

        const assistantMessageContent = `### 📝 Study Note: ${noteData.title}\n\n${noteData.content}${takeawayMd}${tagsMd}`

        const noteMsgId = await addMessage({
          conversation_id: convId,
          role: 'assistant',
          content: assistantMessageContent,
          context_json: JSON.stringify({
            is_note: true,
            note_id: savedNote.id,
            document_id: document.id,
            note_title: noteData.title,
          }),
        })
        if (noteMsgId) {
          setSavedNoteMsgIds((prev) => ({ ...prev, [noteMsgId]: true }))
        }
      } else {
        // Stream the reply into a placeholder message. On a CPU-only local
        // model a non-streaming request leaves the panel blank for minutes,
        // which reads as a hang, so chat always streams when possible.
        let streamBuffer = ''
        let streamId: string | null = null
        let lastFlush = 0
        // onDelta is fire-and-forget (the transport must not await UI writes),
        // so serialize the writes and drain the queue before the final write.
        let writeChain: Promise<unknown> = Promise.resolve()
        const res = await askAI(
          {
            operation: 'chat',
            prompt: trimmed,
            context: aiContext,
            history: priorHistory,
            modelOverride: settings.ai_model !== 'auto' ? settings.ai_model : undefined,
            onDelta: (chunk) => {
              streamBuffer += chunk
              const nowMs = Date.now()
              // Throttle DB writes: a token every few ms would otherwise issue
              // hundreds of writes per second against sql-wasm.
              if (nowMs - lastFlush < 120 && streamBuffer.length < 64) return
              lastFlush = nowMs
              writeChain = writeChain.then(async () => {
                if (!streamId) {
                  streamId = await useAI.getState().addMessage({
                    conversation_id: convId,
                    role: 'assistant',
                    content: streamBuffer,
                  })
                } else {
                  await useAI.getState().updateMessage(streamId, streamBuffer)
                }
              })
            },
          },
          { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'balanced' },
        )
        await writeChain
        if (streamId) {
          await useAI.getState().updateMessage(streamId, res.text)
        } else {
          await addMessage({
            conversation_id: convId,
            role: 'assistant',
            content: res.text,
            model: res.model,
            provider: res.provider,
            tokens_in: res.tokensIn,
            tokens_out: res.tokensOut,
          })
        }
      }
    } catch (e) {
      console.error('Tutor chat request error:', e)
      const errStr = e instanceof Error ? e.message : String(e)
      setError(`Unable to reach AI assistant: ${errStr.length < 120 ? errStr : 'Please verify internet access or configure your provider in Settings.'}`)
      await addMessage({
        conversation_id: convId,
        role: 'assistant',
        content: `_I had trouble getting a response right now (${errStr.length < 100 ? errStr : 'network error'}). Please check your internet connection or AI provider in Settings._`,
      })
    } finally {
      setThinking(false)
      setThinkingPhase(null)
    }
  }

  const handleClose = useCallback((e?: React.MouseEvent | React.PointerEvent) => {
    e?.preventDefault()
    e?.stopPropagation()
    try {
      window.getSelection()?.removeAllRanges()
    } catch {}
    useReader.getState().setPanel(false)
    onClose?.()
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        handleClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handleClose])

  const currentSection = () => {
    if (!document) return undefined
    const sec = useReader.getState().sections.find((s) => s.id === currentSectionId)
    return { title: sec?.title, selected: undefined }
  }

  const hasProvider = !!activeProvider

  return (
    <div className="flex h-full w-full flex-col border-l border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 dark:bg-emerald-500/20">
            <BrandIcon variant="small" size={18} />
          </div>
          <div className="min-w-0">
            <div className="text-[13px] font-semibold leading-tight truncate text-slate-900 dark:text-slate-100">Deniz AI Assistant</div>
            <div className="text-[10px] text-slate-400 truncate">
              {document ? document.title : (hasProvider ? 'Deniz AI' : 'Not configured')}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {conversations.length > 1 && (
            <button
              type="button"
              onClick={() => setShowHistory(!showHistory)}
              className={clsx(
                'flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium transition-colors cursor-pointer',
                showHistory
                  ? 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100',
              )}
              title="Chat history for this book"
              aria-label="Chat history for this book"
            >
              <History size={13} strokeWidth={2} />
              <span>{conversations.length}</span>
            </button>
          )}
          {document && (
            <button
              type="button"
              onClick={() => {
                if (document?.id) {
                  setShowHistory(false)
                  void startNewBookConversation(document.id, document.title)
                }
              }}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              title="Start a new chat for this book"
              aria-label="Start a new chat for this book"
            >
              <RotateCcw size={15} strokeWidth={2.2} />
            </button>
          )}
          {onToggleFullscreen && (
            <button
              type="button"
              onClick={onToggleFullscreen}
              onMouseDown={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
              title={isFullscreen ? 'Exit full screen (Esc)' : 'Full screen'}
              aria-label={isFullscreen ? 'Exit full screen' : 'Chat in full screen'}
            >
              {isFullscreen ? <Minimize2 size={15} strokeWidth={2.2} /> : <Maximize2 size={15} strokeWidth={2.2} />}
            </button>
          )}
          <button
            type="button"
            onClick={handleClose}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            title="Close Deniz Chat (Esc)"
            aria-label="Close Deniz Chat panel"
          >
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {showHistory && (
        <div className="border-b border-slate-200 bg-slate-50/90 p-2.5 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-1.5 flex items-center justify-between px-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>Past conversations</span>
            <span className="text-[10px] font-normal text-slate-400">Offline & local</span>
          </div>
          <div className="max-h-40 space-y-1 overflow-y-auto">
            {conversations.map((c) => {
              const isActive = c.id === activeConversationId
              const dateStr = new Date(c.updated_at).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    void openConversation(c.id, document?.id)
                    setShowHistory(false)
                  }}
                  className={clsx(
                    'flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer',
                    isActive
                      ? 'bg-teal-600 font-medium text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-slate-800',
                  )}
                >
                  <span className="truncate pr-2">{c.title || 'Discussion'}</span>
                  <span className={clsx('shrink-0 text-[10px]', isActive ? 'text-teal-100' : 'text-slate-400')}>
                    {dateStr}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-1.5 dark:border-slate-800">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Context</span>
        <button onClick={() => setShowContext(!showContext)} className="flex items-center gap-1 text-[10px] text-teal-700 dark:text-teal-300 font-medium">
          {describeContextCount(contextText)} used
          <ChevronDown size={10} className={clsx('transition-transform', showContext && 'rotate-180')} />
        </button>
      </div>
      {showContext && (
        <div className="max-h-28 overflow-y-auto border-b border-slate-100 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          {contextText || 'Selecting context as you ask…'}
          {selectedText && (
            <div className="mt-1 rounded-md bg-teal-50 p-2 text-teal-800 dark:bg-teal-950/30 dark:text-teal-200 border border-teal-200/70 dark:border-teal-800">
              <div className="font-medium">Selected text</div>
              <p className="line-clamp-3">{selectedText}</p>
            </div>
          )}
        </div>
      )}

      <div className="relative flex-1 min-h-0 flex flex-col">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
        >
          {messages.length === 0 && (
            <div className="flex flex-col gap-2 pt-2">
              <p className="text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
                Ask anything about {document?.title ? <span className="font-medium text-slate-700 dark:text-slate-300">"{document.title}"</span> : "the page you're reading"}. I'll pull in relevant context and keep your chat saved locally for this book.
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ACTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => ask(q)}
                    disabled={!hasProvider}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:border-teal-400 hover:text-teal-800 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-200"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, idx) => {
            const isNoteMessage =
              m.role === 'assistant' &&
              (m.content.startsWith('### 📝 Study Note:') ||
                (m.context_json && m.context_json.includes('"is_note":true')))

            const precedingUserMsg =
              m.role === 'assistant'
                ? [...messages.slice(0, idx)].reverse().find((prev) => prev.role === 'user')
                : undefined

            const isNoteSaved = isNoteMessage || !!savedNoteMsgIds[m.id]

            return (
              <div
                key={m.id}
                className={clsx(
                  'group max-w-[95%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs transition-all',
                  m.role === 'user'
                    ? 'ml-auto bg-slate-800 text-white shadow-sm dark:bg-slate-700'
                    : isNoteSaved
                    ? 'border border-emerald-300/80 bg-emerald-50/50 text-slate-800 shadow-xs dark:border-emerald-700/60 dark:bg-emerald-950/25 dark:text-slate-200'
                    : 'border border-slate-200/70 bg-slate-50/90 text-slate-800 shadow-xs dark:border-slate-700/60 dark:bg-slate-800 dark:text-slate-200',
                )}
              >
                {m.role === 'assistant' && (
                  <div className="flex items-center justify-between gap-1.5 mb-2 pb-1 border-b border-slate-200/50 dark:border-slate-700/50 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <BrandIcon variant="small" size={14} className="shrink-0" />
                      <span className="truncate">Deniz Assistant</span>
                      {m.model && (
                        <span className="rounded bg-slate-200/70 dark:bg-slate-700/70 px-1.5 py-0.2 text-[9.5px] font-normal text-slate-500 dark:text-slate-400 truncate max-w-[125px]">
                          {m.model.replace(/^pollinations:/, '')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 font-normal shrink-0">
                      {speakingMsgId === m.id ? (
                        <div className="flex items-center gap-1.5 bg-emerald-500/10 dark:bg-emerald-500/20 rounded-md px-2 py-0.5 border border-emerald-500/30">
                          <button
                            type="button"
                            onClick={() => speechService.speak(m.id, m.content)}
                            className="flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300 hover:text-emerald-800 transition-colors cursor-pointer"
                            title={isPaused ? 'Resume speaking' : 'Pause speaking'}
                            aria-label={isPaused ? 'Resume' : 'Pause'}
                          >
                            {isPaused ? <Play size={11} className="fill-current" /> : <Pause size={11} className="fill-current" />}
                            <span>{isPaused ? 'Paused' : 'Listening…'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              cycleSpeechRate()
                            }}
                            className="rounded bg-emerald-600/15 dark:bg-emerald-400/20 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-600/30 transition-colors cursor-pointer"
                            title="Reading speed (click to cycle: 1x, 1.25x, 1.5x, 1.75x, 2x)"
                          >
                            {speechRate}x
                          </button>
                          <button
                            type="button"
                            onClick={() => speechService.stop()}
                            className="text-slate-400 hover:text-rose-500 ml-0.5 transition-colors cursor-pointer"
                            title="Stop audio"
                            aria-label="Stop audio"
                          >
                            <Square size={10} className="fill-current" />
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => speechService.speak(m.id, m.content)}
                            className="flex items-center gap-1 text-[10.5px] text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-300 rounded px-1.5 py-0.5 hover:bg-slate-200/50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer"
                            title={`Listen to this response (${speechRate}x speed)`}
                            aria-label="Listen to response"
                          >
                            <Volume2 size={12} strokeWidth={2.2} />
                            <span>Listen</span>
                          </button>
                          <button
                            type="button"
                            onClick={cycleSpeechRate}
                            className="text-[10px] font-mono text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 rounded px-1 py-0.5 hover:bg-slate-200/50 dark:hover:bg-slate-700/50 transition-colors cursor-pointer"
                            title="Reading speed (click to cycle: 1x, 1.25x, 1.5x, 1.75x, 2x)"
                          >
                            {speechRate}x
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
                {m.role === 'assistant' ? (
                  <FormattedMessage content={m.content} />
                ) : (
                  <div className="whitespace-pre-wrap">{m.content}</div>
                )}
                {(isNoteMessage || isNoteSaved) && (
                  <div className="mt-3 flex items-center justify-between border-t border-teal-200/70 pt-2 dark:border-teal-800/60">
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      <Check size={12} strokeWidth={2.5} /> Saved to Notebook
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        useApp.getState().setRoute({ name: 'notebooks', documentId: document?.id })
                      }}
                      className="flex items-center gap-1 rounded-md bg-teal-600 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs hover:bg-teal-700 transition-colors cursor-pointer"
                    >
                      <BookMarked size={12} />
                      <span>Open in Notebook</span>
                    </button>
                  </div>
                )}

                {m.role === 'assistant' && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 border-t border-slate-200/60 pt-2 dark:border-slate-700/50 text-slate-400 dark:text-slate-400">
                    <div className="flex flex-wrap items-center gap-0.5">
                      {/* Copy response button */}
                      <button
                        type="button"
                        onClick={() => void handleCopyMessage(m.id, m.content)}
                        className={clsx(
                          'flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                          copiedMsgId === m.id
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                        )}
                        title="Copy response"
                        aria-label="Copy response"
                      >
                        {copiedMsgId === m.id ? <Check size={12} strokeWidth={2.4} /> : <Copy size={12} />}
                        <span>{copiedMsgId === m.id ? 'Copied' : 'Copy'}</span>
                      </button>

                      {/* Voice Reader in bottom bar as well */}
                      {speakingMsgId === m.id ? (
                        <div className="flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                          <button
                            type="button"
                            onClick={() => speechService.speak(m.id, m.content)}
                            className="flex items-center gap-1 cursor-pointer"
                            title={isPaused ? 'Resume reading' : 'Pause reading'}
                          >
                            {isPaused ? <Play size={11} className="fill-current" /> : <Pause size={11} className="fill-current" />}
                            <span>{isPaused ? 'Resume' : 'Pause'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={cycleSpeechRate}
                            className="rounded bg-emerald-600/20 px-1 text-[10px] font-bold cursor-pointer"
                            title="Change reading speed"
                          >
                            {speechRate}x
                          </button>
                          <button
                            type="button"
                            onClick={() => speechService.stop()}
                            className="hover:text-rose-500 ml-0.5 cursor-pointer"
                            title="Stop reading"
                          >
                            <Square size={10} className="fill-current" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => speechService.speak(m.id, m.content)}
                          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200 transition-colors cursor-pointer"
                          title={`Read aloud (${speechRate}x)`}
                          aria-label="Read aloud"
                        >
                          <Volume2 size={12} />
                          <span>Read</span>
                        </button>
                      )}

                      {/* Save to Notebook button */}
                      {document && (
                        <button
                          type="button"
                          onClick={() => void handleSaveMessageAsNote(m.id, m.content)}
                          disabled={isNoteSaved}
                          className={clsx(
                            'flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                            isNoteSaved
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                          )}
                          title={isNoteSaved ? 'Saved in Notebook' : 'Save response to Notebook'}
                          aria-label="Save response to Notebook"
                        >
                          {isNoteSaved ? <Check size={12} strokeWidth={2.4} /> : <BookmarkPlus size={12} />}
                          <span>{isNoteSaved ? 'Saved' : 'Save Note'}</span>
                        </button>
                      )}

                      {/* Regenerate response button */}
                      {precedingUserMsg && (
                        <button
                          type="button"
                          onClick={() => void ask(precedingUserMsg.content)}
                          disabled={thinking || !hasProvider}
                          className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-40 dark:hover:bg-slate-700/70 dark:hover:text-slate-200 transition-colors cursor-pointer"
                          title="Regenerate response"
                          aria-label="Regenerate response"
                        >
                          <RefreshCw size={12} />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>

                    {/* Helpful / Not helpful feedback buttons */}
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setFeedbackByMsg((prev) => ({
                            ...prev,
                            [m.id]: prev[m.id] === 'up' ? undefined! : 'up',
                          }))
                        }
                        className={clsx(
                          'flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer',
                          feedbackByMsg[m.id] === 'up'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                        )}
                        title="Good response"
                        aria-label="Good response"
                      >
                        <ThumbsUp size={11.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFeedbackByMsg((prev) => ({
                            ...prev,
                            [m.id]: prev[m.id] === 'down' ? undefined! : 'down',
                          }))
                        }
                        className={clsx(
                          'flex h-6 w-6 items-center justify-center rounded-md transition-colors cursor-pointer',
                          feedbackByMsg[m.id] === 'down'
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                            : 'hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700/70 dark:hover:text-slate-200',
                        )}
                        title="Poor response"
                        aria-label="Poor response"
                      >
                        <ThumbsDown size={11.5} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {thinking && (
            <div className="flex items-center gap-2.5 rounded-xl border border-teal-100 bg-teal-50/70 px-3.5 py-2 text-[12px] text-teal-900 shadow-xs dark:border-teal-900/40 dark:bg-teal-950/30 dark:text-teal-200 animate-pulse">
              <Loader2 size={13} className="animate-spin text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="font-medium">
                {thinkingPhase === 'retrieving'
                  ? 'Gathering page context…'
                  : 'Deniz AI is answering…'}
              </span>
            </div>
          )}
          {error && <div className="text-[12px] text-rose-500">{error}</div>}
          <div ref={endRef} />
        </div>

        {showScrollBottom && (
          <button
            type="button"
            onClick={() => scrollToBottom('smooth')}
            className="absolute bottom-3 right-4 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-slate-900/90 text-white shadow-xl ring-1 ring-white/20 backdrop-blur-md transition-all hover:bg-teal-600 hover:scale-105 active:scale-95 dark:bg-teal-600 dark:text-white dark:hover:bg-teal-500 cursor-pointer animate-in fade-in zoom-in-90 duration-150"
            title="Jump to last message"
            aria-label="Scroll to bottom"
          >
            <ArrowDown size={16} strokeWidth={2.5} />
          </button>
        )}
      </div>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        {selectedText && (
          <div className="mb-2.5 rounded-lg border border-teal-200/90 bg-teal-50/90 p-2.5 text-[12px] text-teal-950 dark:border-teal-800/80 dark:bg-teal-950/40 dark:text-teal-200 shadow-xs animate-in fade-in duration-150">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0">
                <div className="flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200 mt-0.5">
                  <BrandIcon variant="small" size={12} />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                    Selected Excerpt
                  </div>
                  <p className="line-clamp-3 text-[12px] leading-snug italic text-slate-700 dark:text-slate-200 mt-0.5">
                    "{selectedText}"
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedText(null)
                  setSelectedTextForTutor(null)
                }}
                className="shrink-0 rounded p-1 text-slate-400 hover:bg-teal-100 hover:text-slate-700 dark:hover:bg-teal-900 dark:hover:text-slate-200 cursor-pointer"
                title="Clear selected excerpt"
                aria-label="Clear selected excerpt"
              >
                <X size={13} />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1 border-t border-teal-200/60 pt-2 dark:border-teal-800/60">
              <button
                type="button"
                onClick={() => ask('/note')}
                disabled={thinking || !hasProvider}
                className="rounded-full border border-teal-600 bg-teal-600 px-2.5 py-0.5 text-[10.5px] font-semibold text-white shadow-2xs hover:bg-teal-700 cursor-pointer disabled:opacity-50 transition-colors flex items-center gap-1"
              >
                <span>📝 /note</span>
                <span>Save Note</span>
              </button>
              {['Explain this simply', 'Why is this important?', 'Give an example'].map((act) => (
                <button
                  key={act}
                  type="button"
                  onClick={() => ask(act)}
                  disabled={thinking || !hasProvider}
                  className="rounded-full border border-teal-200/80 bg-white/90 px-2.5 py-0.5 text-[10.5px] font-medium text-teal-800 shadow-2xs hover:bg-teal-100/70 dark:border-teal-700/60 dark:bg-slate-800 dark:text-teal-200 dark:hover:bg-teal-900/60 cursor-pointer disabled:opacity-50 transition-colors"
                >
                  {act}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ChatGPT / Codex style rounded composer box */}
        <div className="relative rounded-2xl border border-slate-200/90 bg-slate-50/75 p-2 shadow-xs transition-all focus-within:border-teal-500/80 focus-within:bg-white focus-within:ring-2 focus-within:ring-teal-500/15 dark:border-slate-700/80 dark:bg-slate-800/80 dark:focus-within:border-teal-500/70 dark:focus-within:bg-slate-800">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value)
              const el = e.target
              el.style.height = 'auto'
              el.style.height = `${Math.min(el.scrollHeight, 132)}px`
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void ask(input)
                if (textareaRef.current) {
                  textareaRef.current.style.height = 'auto'
                }
              }
            }}
            rows={1}
            placeholder={
              hasProvider
                ? selectedText
                  ? 'Ask anything about this selection…'
                  : 'Ask anything, or type /note to save a study note…'
                : 'Configure an AI provider first'
            }
            className="max-h-32 min-h-[36px] w-full resize-none bg-transparent px-2 py-1 text-[13px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />

          <div className="mt-1 flex items-center justify-between gap-1.5 border-t border-slate-200/50 pt-1.5 px-1 dark:border-slate-700/50">
            <div className="flex items-center gap-1.5 min-w-0">
              {/* Model Selector Pill & Popover (synced with Settings) */}
              <div ref={modelMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowModelMenu((prev) => !prev)}
                  className={clsx(
                    'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer max-w-[190px]',
                    showModelMenu
                      ? 'border-teal-500/60 bg-teal-50 text-teal-800 dark:border-teal-500/50 dark:bg-teal-950/50 dark:text-teal-200'
                      : 'border-slate-200/90 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100/80 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:bg-slate-700/70',
                  )}
                  title={`Current model: ${currentModelInfo.label} (${currentModelInfo.description})`}
                  aria-label="Select AI Model"
                >
                  <Sparkles size={11.5} className="shrink-0 text-teal-600 dark:text-teal-400" />
                  <span className="truncate">{currentModelInfo.shortLabel}</span>
                  <ChevronDown
                    size={11}
                    className={clsx('shrink-0 text-slate-400 transition-transform', showModelMenu && 'rotate-180')}
                  />
                </button>

                {showModelMenu && (
                  <div className="absolute bottom-full left-0 z-30 mb-2 w-72 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900 animate-in fade-in slide-in-from-bottom-2 duration-150">
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      Recommended
                    </div>
                    {SELECTABLE_AI_MODELS.filter((m) => m.family === 'auto').map((m) => {
                      const active = (settings.ai_model || 'auto') === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            void setSettings({ ai_model: m.id })
                            setShowModelMenu(false)
                          }}
                          className={clsx(
                            'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-teal-50/90 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] font-semibold truncate">{m.label}</span>
                              <span className="rounded bg-emerald-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {m.badge}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-400 line-clamp-1">
                              {m.description}
                            </div>
                          </div>
                          {active && <Check size={13} className="mt-0.5 shrink-0 text-teal-600 dark:text-teal-400" />}
                        </button>
                      )
                    })}

                    <div className="mt-1.5 border-t border-slate-100 pt-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                      Free Non-Gemini Models (No Key)
                    </div>
                    {SELECTABLE_AI_MODELS.filter((m) => m.family === 'free-non-gemini').map((m) => {
                      const active = settings.ai_model === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            void setSettings({ ai_model: m.id })
                            setShowModelMenu(false)
                          }}
                          className={clsx(
                            'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-teal-50/90 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] font-semibold truncate">{m.label}</span>
                              <span className="rounded bg-violet-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-violet-700 dark:text-violet-300">
                                {m.badge}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-400 line-clamp-1">
                              {m.description}
                            </div>
                          </div>
                          {active && <Check size={13} className="mt-0.5 shrink-0 text-teal-600 dark:text-teal-400" />}
                        </button>
                      )
                    })}

                    <div className="mt-1.5 border-t border-slate-100 pt-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                      High-Quota Gemini Free Pools
                    </div>
                    {SELECTABLE_AI_MODELS.filter((m) => m.family === 'gemini-free').map((m) => {
                      const active = settings.ai_model === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            void setSettings({ ai_model: m.id })
                            setShowModelMenu(false)
                          }}
                          className={clsx(
                            'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-teal-50/90 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] font-semibold truncate">{m.label}</span>
                              <span className="rounded bg-sky-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-sky-700 dark:text-sky-300">
                                {m.badge}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-400 line-clamp-1">
                              {m.description}
                            </div>
                          </div>
                          {active && <Check size={13} className="mt-0.5 shrink-0 text-teal-600 dark:text-teal-400" />}
                        </button>
                      )
                    })}

                    <div className="mt-1.5 border-t border-slate-100 pt-1.5 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                      Groq & OpenRouter Free Models
                    </div>
                    {SELECTABLE_AI_MODELS.filter((m) => m.family === 'groq-openrouter').map((m) => {
                      const active = settings.ai_model === m.id
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            void setSettings({ ai_model: m.id })
                            setShowModelMenu(false)
                          }}
                          className={clsx(
                            'flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors cursor-pointer',
                            active
                              ? 'bg-teal-50/90 text-teal-900 dark:bg-teal-950/50 dark:text-teal-100'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800/80',
                          )}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[11.5px] font-semibold truncate">{m.label}</span>
                              <span className="rounded bg-amber-500/15 px-1.5 py-0.2 text-[9.5px] font-semibold text-amber-700 dark:text-amber-300">
                                {m.badge}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 dark:text-slate-400 line-clamp-1">
                              {m.description}
                            </div>
                          </div>
                          {active && <Check size={13} className="mt-0.5 shrink-0 text-teal-600 dark:text-teal-400" />}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Quick /note command helper button */}
              <button
                type="button"
                onClick={() => {
                  if (input.trim().toLowerCase().startsWith('/note')) {
                    void ask(input)
                  } else if (input.trim()) {
                    void ask(`/note ${input.trim()}`)
                  } else {
                    setInput('/note ')
                    textareaRef.current?.focus()
                  }
                }}
                disabled={thinking || !hasProvider}
                className="flex items-center gap-1 rounded-full border border-slate-200/90 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:border-teal-400 hover:text-teal-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-300 dark:hover:border-teal-600 dark:hover:text-teal-300 transition-colors cursor-pointer"
                title="Create a structured study note (/note)"
              >
                <span>📝 /note</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                void ask(input)
                if (textareaRef.current) {
                  textareaRef.current.style.height = 'auto'
                }
              }}
              disabled={!input.trim() || !hasProvider || thinking}
              aria-label="Send message"
              title="Send (Enter)"
              className={clsx(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-all cursor-pointer',
                input.trim() && hasProvider && !thinking
                  ? 'bg-teal-600 text-white shadow-xs hover:bg-teal-700 active:scale-95'
                  : 'bg-slate-200 text-slate-400 dark:bg-slate-700 dark:text-slate-500 cursor-not-allowed',
              )}
            >
              {thinking ? <Loader2 size={14} className="animate-spin" /> : <ArrowUp size={15} strokeWidth={2.5} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function describeContext(ctx: AIContext | null): string {
  if (!ctx) return ''
  const chips: string[] = []
  if (ctx.document_id) chips.push('Document')
  if (ctx.selected_text && ctx.page_number) chips.push(`Page ${ctx.page_number}`)
  if (ctx.selected_text) chips.push('Selected text')
  if (ctx.selected_text && ctx.section_title) chips.push(ctx.section_title)
  if (ctx.chunks?.length) chips.push(`${ctx.chunks.length} excerpts`)
  return chips.join(' · ')
}

function describeContextCount(contextText: string): string {
  const chips = contextText.split(' · ').filter((c) => c && c !== 'Document')
  return chips.length > 0 ? String(chips.length) : '0'
}

function useTutorState() {
  const all = useAI()
  return {
    activeProvider: all.activeProvider,
    messages: all.messages,
    conversations: all.conversations,
    activeConversationId: all.activeConversationId,
    activeDocumentId: all.activeDocumentId,
    addMessage: all.addMessage,
    openConversation: all.openConversation,
    openBookConversation: all.openBookConversation,
    startNewBookConversation: all.startNewBookConversation,
    loadProviders: all.loadProviders,
    thinking: all.thinking,
    setThinking: all.setThinking,
  }
}
