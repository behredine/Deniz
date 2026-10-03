// AI tutor panel state (spec §12-13): conversations, context selection,
// provider config.

import { create } from 'zustand'
import type { AIProvider, Conversation, Message } from '../types'
import { exec, queryAll } from '../lib/db'
import { defaultAIProvider, isDefaultAIProvider } from '../lib/ai/omniroute'
import { isLocalBaseUrl } from '../lib/ai/providers'

interface AIState {
  providers: AIProvider[]
  activeProvider: AIProvider | null
  conversations: Conversation[]
  activeConversationId: string | null
  activeDocumentId: string | null
  messages: Message[]
  thinking: boolean
  contextChips: { selected: string[]; available: string[] }
  setThinking: (v: boolean) => void
  loadProviders: () => Promise<void>
  saveProvider: (p: Omit<AIProvider, 'id'> & { id?: string }) => Promise<void>
  deleteProvider: (id: string) => Promise<void>
  activateProvider: (id: string) => Promise<void>
  loadConversations: (documentId?: string) => Promise<void>
  openConversation: (id: string | null, documentId?: string, title?: string) => Promise<void>
  openBookConversation: (documentId: string, title?: string) => Promise<void>
  startNewBookConversation: (documentId: string, title?: string) => Promise<void>
  resetActiveConversation: () => void
  addMessage: (m: Omit<Message, 'id' | 'created_at'>) => Promise<string>
  /** Appends or replaces text of an existing message; used for streaming. */
  updateMessage: (id: string, content: string) => Promise<void>
}

export const useAI = create<AIState>((set, get) => ({
  providers: [],
  activeProvider: null,
  conversations: [],
  activeConversationId: null,
  activeDocumentId: null,
  messages: [],
  thinking: false,
  contextChips: { selected: [], available: [] },

  setThinking: (v) => set({ thinking: v }),

  loadProviders: async () => {
    const rows = await queryAll<Omit<AIProvider, 'enabled'> & { enabled: number }>(
      'SELECT * FROM ai_providers ORDER BY created_at',
    )
    const storedProviders = rows.map((r) => ({ ...r, enabled: r.enabled === 1 }))
    // A local provider is reachable without an API key; an empty key must not
    // disqualify it, otherwise the saved Ollama setup silently disappears and
    // the default cloud provider takes over.
    const activeStored = storedProviders.find((p) => p.enabled && (p.api_key || isLocalBaseUrl(p.base_url)))
    const active = activeStored ?? defaultAIProvider
    const providers = [
      { ...defaultAIProvider, enabled: !activeStored },
      ...storedProviders.filter((p) => !isDefaultAIProvider(p)),
    ]
    set({ providers, activeProvider: active })
  },

  saveProvider: async (p) => {
    const id = p.id ?? crypto.randomUUID()
    await exec(
      `INSERT INTO ai_providers (id, name, kind, api_key, base_url, model, enabled, created_at)
       VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind, api_key=excluded.api_key,
         base_url=excluded.base_url, model=excluded.model, enabled=excluded.enabled`,
      [id, p.name, p.kind, p.api_key, p.base_url ?? null, p.model ?? null, p.enabled ? 1 : 0, new Date().toISOString()],
    )
    await get().loadProviders()
  },

  deleteProvider: async (id) => {
    await exec('DELETE FROM ai_providers WHERE id = ?1', [id])
    await get().loadProviders()
  },

  activateProvider: async (id) => {
    if (isDefaultAIProvider({ id } as AIProvider)) {
      await exec('UPDATE ai_providers SET enabled = 0')
    } else {
      await exec('UPDATE ai_providers SET enabled = CASE WHEN id = ?1 THEN 1 ELSE 0 END', [id])
    }
    await get().loadProviders()
  },

  loadConversations: async (documentId?: string) => {
    const convos = documentId
      ? await queryAll<Conversation>(
          'SELECT * FROM conversations WHERE document_id = ?1 ORDER BY updated_at DESC',
          [documentId],
        )
      : await queryAll<Conversation>('SELECT * FROM conversations ORDER BY updated_at DESC')
    set({ conversations: convos })
  },

  openConversation: async (id, documentId, title) => {
    if (id) {
      const conv = await queryAll<Conversation>('SELECT * FROM conversations WHERE id = ?1', [id])
      const docId = documentId ?? conv[0]?.document_id ?? null
      const messages = await queryAll<Message>(
        'SELECT * FROM messages WHERE conversation_id = ?1 ORDER BY created_at ASC',
        [id],
      )
      set({ activeConversationId: id, activeDocumentId: docId, messages })
      if (docId) {
        await get().loadConversations(docId)
      }
    } else if (documentId) {
      await get().openBookConversation(documentId, title)
    } else {
      const convId = crypto.randomUUID()
      const now = new Date().toISOString()
      await exec(
        'INSERT INTO conversations (id, document_id, title, created_at, updated_at) VALUES (?,?,?,?,?)',
        [convId, null, 'General discussion', now, now],
      )
      set({ activeConversationId: convId, activeDocumentId: null, messages: [] })
      await get().loadConversations()
    }
  },

  openBookConversation: async (documentId: string, title?: string) => {
    const currentActiveDoc = get().activeDocumentId
    const currentConvId = get().activeConversationId
    if (currentActiveDoc === documentId && currentConvId) {
      return
    }

    // Immediately isolate state so previous book's chat doesn't linger for even 1 frame
    if (currentActiveDoc !== documentId) {
      set({
        activeDocumentId: documentId,
        activeConversationId: null,
        messages: [],
      })
    }

    // 1. Check local SQLite for any existing discussion for this specific book
    const convs = await queryAll<Conversation>(
      'SELECT * FROM conversations WHERE document_id = ?1 ORDER BY updated_at DESC LIMIT 1',
      [documentId],
    )

    // Guard against race conditions if user switched documents while query was running
    if (get().activeDocumentId !== documentId) {
      return
    }

    if (convs.length > 0 && convs[0].id) {
      const conv = convs[0]
      const messages = await queryAll<Message>(
        'SELECT * FROM messages WHERE conversation_id = ?1 ORDER BY created_at ASC',
        [conv.id],
      )
      if (get().activeDocumentId === documentId) {
        set({
          activeDocumentId: documentId,
          activeConversationId: conv.id,
          messages,
        })
      }
    } else {
      // 2. First time opening this book: create a fresh, dedicated discussion in local SQLite
      const convId = crypto.randomUUID()
      const now = new Date().toISOString()
      const convTitle = title ? `Chat · ${title}` : 'Book Discussion'
      await exec(
        'INSERT INTO conversations (id, document_id, title, created_at, updated_at) VALUES (?,?,?,?,?)',
        [convId, documentId, convTitle, now, now],
      )
      if (get().activeDocumentId === documentId) {
        set({
          activeDocumentId: documentId,
          activeConversationId: convId,
          messages: [],
        })
      }
    }
    await get().loadConversations(documentId)
  },

  startNewBookConversation: async (documentId: string, title?: string) => {
    const convId = crypto.randomUUID()
    const now = new Date().toISOString()
    const convTitle = title ? `Chat · ${title}` : 'Book Discussion'
    await exec(
      'INSERT INTO conversations (id, document_id, title, created_at, updated_at) VALUES (?,?,?,?,?)',
      [convId, documentId, convTitle, now, now],
    )
    set({
      activeDocumentId: documentId,
      activeConversationId: convId,
      messages: [],
    })
    await get().loadConversations(documentId)
  },

  resetActiveConversation: () => {
    set({
      activeDocumentId: null,
      activeConversationId: null,
      messages: [],
    })
  },

  addMessage: async (m) => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    await exec(
      `INSERT INTO messages (id, conversation_id, role, content, context_json, tokens_in, tokens_out, model, provider, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        m.conversation_id,
        m.role,
        m.content,
        m.context_json ?? null,
        m.tokens_in ?? 0,
        m.tokens_out ?? 0,
        m.model ?? null,
        m.provider ?? null,
        now,
      ],
    )
    await exec("UPDATE conversations SET updated_at = ?1 WHERE id = ?2", [
      now,
      m.conversation_id,
    ])
    set((s) => ({ messages: [...s.messages, { ...m, id, created_at: now }] }))
    return id
  },

  updateMessage: async (id, content) => {
    await exec('UPDATE messages SET content = ?1 WHERE id = ?2', [content, id])
    set((s) => ({
      messages: s.messages.map((msg) => (msg.id === id ? { ...msg, content } : msg)),
    }))
  },
}))
