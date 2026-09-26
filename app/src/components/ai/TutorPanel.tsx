// AI Tutor panel (spec §12-13): contextual side panel with conversation,
// context chips, quick actions, and follow-up suggestions.

import { useEffect, useRef, useState } from 'react'
import type { AIContext } from '../../types'
import { useAI } from '../../stores/useAI'
import { useReader } from '../../stores/useReader'
import { useApp } from '../../stores/useApp'
import { askAI } from '../../lib/ai'
import { retrieveContext } from '../../lib/retrieval'
import { Button } from '../ui/button'
import { Sparkles, X, Send, Loader2, ChevronDown } from 'lucide-react'
import { clsx } from 'clsx'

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

    const section = document ? currentSection() : undefined

    const ctx = await retrieveContext({
      documentId: document.id,
      pageNumber: pageNumber || document.last_page,
      selectedText: selectedText ?? section?.selected,
      query: trimmed,
      maxChunks: 6,
    })

    const aiContext: AIContext = {
      document_id: document.id,
      page_number: pageNumber || document.last_page,
      selected_text: selectedText ?? undefined,
      section_title: section?.title,
      chunks: ctx.chunks,
    }
    setThinking(true)
    setContextText(describeContext(aiContext))
    await addMessage({ conversation_id: convId, role: 'user', content: trimmed, context_json: JSON.stringify(aiContext) })
    setInput('')
    setSelectedText(null)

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
    }
  }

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
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-cyan-500 to-sky-600 text-white shadow-sm shadow-sky-500/25">
            <Sparkles size={12} />
          </div>
          <div>
            <div className="text-[13px] font-semibold">Deniz AI Tutor</div>
            <div className="text-[10px] text-slate-400">{hasProvider ? activeProvider.name : 'Not configured'}</div>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close panel">
          <X size={15} />
        </Button>
      </div>

      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-1.5 dark:border-slate-800">
        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">Context</span>
        <button onClick={() => setShowContext(!showContext)} className="flex items-center gap-1 text-[10px] text-sky-600 dark:text-sky-400 font-medium">
          {describeContextCount(contextText)} used
          <ChevronDown size={10} className={clsx('transition-transform', showContext && 'rotate-180')} />
        </button>
      </div>
      {showContext && (
        <div className="max-h-28 overflow-y-auto border-b border-slate-100 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800">
          {contextText || 'Selecting context as you ask…'}
          {selectedText && (
            <div className="mt-1 rounded-md bg-sky-500/10 p-2 text-sky-700 dark:text-sky-300 border border-sky-200/50 dark:border-sky-500/30">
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
                  className="rounded-full border border-slate-200 px-2.5 py-1 text-[11px] text-slate-600 transition-colors hover:border-sky-300 hover:text-sky-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:text-sky-300"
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
              'max-w-[92%] rounded-xl px-3 py-2 text-[13px] leading-relaxed shadow-sm',
              m.role === 'user'
                ? 'ml-auto bg-gradient-to-r from-sky-600 to-teal-600 text-white shadow-sky-500/15'
                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
            )}
          >
            <div className="whitespace-pre-wrap">{m.content}</div>
            {m.model && m.role === 'assistant' && (
              <div className="mt-1 text-[10px] opacity-50">{m.model}</div>
            )}
          </div>
        ))}

        {thinking && (
          <div className="flex items-center gap-2 text-[12px] text-slate-400">
            <Loader2 size={13} className="animate-spin text-sky-500" /> Reading the relevant context…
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
            className="max-h-28 min-h-[36px] flex-1 resize-none rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-400 dark:border-slate-600 dark:bg-slate-800"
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