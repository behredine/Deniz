// AI Tutor panel (spec §12-13): contextual side panel with conversation,
// context chips, quick actions, and follow-up suggestions.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { AIContext } from '../../types'
import { useAI } from '../../stores/useAI'
import { useReader } from '../../stores/useReader'
import { useApp } from '../../stores/useApp'
import { askAI } from '../../lib/ai'
import { retrieveContext } from '../../lib/retrieval'
import { Button } from '../ui/button'
import { X, Send, Loader2, ChevronDown } from 'lucide-react'
import { clsx } from 'clsx'
import { WaterWaveMark } from '../ui/WaterWaveMark'
import { FormattedMessage } from './FormattedMessage'

const QUICK_ACTIONS = [
  'Explain this simply',
  'Why is this true?',
  'Give me an example',
  "What is the author trying to say?",
  'Quiz me on this',
]

export function TutorPanel({ onClose }: { onClose: () => void }) {
  const document = useReader((s) => s.document)
  const currentSectionId = useReader((s) => s.currentSectionId)
  const pageNumber = useReader((s) => s.currentPage)
  const { activeProvider, messages, activeConversationId, addMessage, openConversation, thinking, setThinking } =
    useTutorState()
  const settings = useApp((s) => s.settings)
  const [input, setInput] = useState('')
  const [contextText, setContextText] = useState('')
  const [selectedText, setSelectedText] = useState<string | null>(null)
  const [showContext, setShowContext] = useState(false)
  const [thinkingPhase, setThinkingPhase] = useState<'retrieving' | 'answering' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!activeConversationId) void openConversation(null)
  }, [activeConversationId, openConversation])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const ask = async (question: string) => {
    const trimmed = question.trim()
    if (!trimmed || thinking) return
    if (!activeProvider || !document) {
      setError('No AI provider configured. Add an API key in Settings → AI.')
      return
    }
    setError(null)
    const convId = activeConversationId ?? crypto.randomUUID()
    if (!activeConversationId) await openConversation(convId)

    // Immediate responsiveness: clear input, post user message immediately
    setInput('')
    const currentSelection = selectedText
    setSelectedText(null)
    setThinking(true)
    setThinkingPhase('retrieving')

    const section = document ? currentSection() : undefined

    let aiContext: AIContext | undefined
    try {
      const ctx = await retrieveContext({
        documentId: document.id,
        pageNumber: pageNumber || document.last_page,
        selectedText: currentSelection ?? section?.selected,
        query: trimmed,
        maxChunks: 6,
      })

      aiContext = {
        document_id: document.id,
        page_number: pageNumber || document.last_page,
        selected_text: currentSelection ?? undefined,
        section_title: section?.title,
        chunks: ctx.chunks,
      }
      setContextText(describeContext(aiContext))
    } catch (retrieveErr) {
      console.warn('Context retrieval notice:', retrieveErr)
    }

    await addMessage({
      conversation_id: convId,
      role: 'user',
      content: trimmed,
      context_json: aiContext ? JSON.stringify(aiContext) : undefined,
    })

    setThinkingPhase('answering')

    try {
      const res = await askAI(
        {
          operation: 'chat',
          prompt: trimmed,
          context: aiContext,
          modelOverride: settings.ai_model !== 'auto' ? settings.ai_model : undefined,
        },
        { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'balanced' },
      )
      await addMessage({
        conversation_id: convId,
        role: 'assistant',
        content: res.text,
        model: res.model,
        provider: res.provider,
        tokens_in: res.tokensIn,
        tokens_out: res.tokensOut,
      })
    } catch (e) {
      console.error(e)
      setError(e instanceof Error ? e.message : 'AI request failed')
      await addMessage({
        conversation_id: convId,
        role: 'assistant',
        content: '_⚠️ I hit an error while answering. Please check your AI settings and try again._',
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
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-slate-800 text-teal-300 dark:bg-slate-700">
            <WaterWaveMark size={15} />
          </div>
          <div>
            <div className="text-[13px] font-semibold">Deniz AI Tutor</div>
            <div className="text-[10px] text-slate-400">{hasProvider ? activeProvider.name : 'Not configured'}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          onMouseDown={(e) => e.stopPropagation()}
          onMouseUp={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
          title="Close AI Tutor (Esc)"
          aria-label="Close AI Tutor panel"
        >
          <X size={18} strokeWidth={2.2} />
        </button>
      </div>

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

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {messages.length === 0 && (
          <div className="flex flex-col gap-2 pt-2">
            <p className="text-[13px] leading-relaxed text-slate-500 dark:text-slate-400">
              Ask anything about the page you're reading. I'll pull in only the relevant
              context from your document.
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

        {messages.map((m) => (
          <div
            key={m.id}
            className={clsx(
              'max-w-[94%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed shadow-xs transition-all',
              m.role === 'user'
                ? 'ml-auto bg-slate-800 text-white shadow-sm dark:bg-slate-700'
                : 'border border-slate-200/70 bg-slate-50/90 text-slate-800 shadow-xs dark:border-slate-700/60 dark:bg-slate-800 dark:text-slate-200',
            )}
          >
            {m.role === 'assistant' ? (
              <FormattedMessage content={m.content} />
            ) : (
              <div className="whitespace-pre-wrap">{m.content}</div>
            )}
            {m.model && m.role === 'assistant' && (
              <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-1 text-[10px] text-slate-400 dark:border-slate-700/50 dark:text-slate-500">
                <span>{m.provider ? `${m.provider} • ` : ''}{m.model}</span>
              </div>
            )}
          </div>
        ))}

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

      <div className="border-t border-slate-200 p-3 dark:border-slate-800">
        <div className="flex items-end gap-2">
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void ask(input)
              }
            }}
            rows={1}
            placeholder={hasProvider ? 'Ask about this page…' : 'Configure an AI provider first'}
            className="max-h-28 min-h-[36px] flex-1 resize-none rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-teal-600/25 focus:border-teal-600 dark:border-slate-600 dark:bg-slate-800"
          />
          <Button size="icon" onClick={() => ask(input)} disabled={!input.trim() || !hasProvider} aria-label="Send">
            {thinking ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
          </Button>
        </div>
      </div>
    </div>
  )
}

function describeContext(ctx: AIContext | null): string {
  if (!ctx) return ''
  const chips: string[] = []
  if (ctx.document_id) chips.push('Document')
  if (ctx.page_number) chips.push(`Page ${ctx.page_number}`)
  if (ctx.section_title) chips.push(ctx.section_title)
  if (ctx.selected_text) chips.push('Selected text')
  if (ctx.chunks?.length) chips.push(`${ctx.chunks.length} excerpts`)
  return chips.join(' · ')
}

function describeContextCount(contextText: string): string {
  const chips = contextText.split(' · ').filter((c) => c && c !== 'Document')
  return chips.length > 0 ? String(chips.length) : '0'
}

function useTutorState() {
  const all = useAI()
  const [thinking, setThinking] = useState(false)
  return {
    activeProvider: all.activeProvider,
    messages: all.messages,
    activeConversationId: all.activeConversationId,
    addMessage: all.addMessage,
    openConversation: all.openConversation,
    loadProviders: all.loadProviders,
    thinking,
    setThinking,
  }
}
