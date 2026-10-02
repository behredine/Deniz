// AI tutor panel state (spec §12-13): conversations, context selection,
// provider config.

import { create } from 'zustand'
import type { AIProvider, Conversation, Message } from '../types'
import { exec, queryAll } from '../lib/db'
import { defaultAIProvider, isDefaultAIProvider } from '../lib/ai/omniroute'

interface AIState {
  providers: AIProvider[]
  activeProvider: AIProvider | null
  conversations: Conversation[]
  activeConversationId: string | null
  messages: Message[]
  thinking: boolean
  contextChips: { selected: string[]; available: string[] }
  setThinking: (v: boolean) => void
  loadProviders: () => Promise<void>
  saveProvider: (p: Omit<AIProvider, 'id'> & { id?: string }) => Promise<void>
  deleteProvider: (id: string) => Promise<void>
  activateProvider: (id: string) => Promise<void>
  loadConversations: () => Promise<void>
  openConversation: (id: string | null) => Promise<void>
  addMessage: (m: Omit<Message, 'id' | 'created_at'>) => Promise<void>
}

export const useAI = create<AIState>((set, get) => ({
  providers: [],
  activeProvider: null,
  conversations: [],
  activeConversationId: null,
  messages: [],
  thinking: false,
  contextChips: { selected: [], available: [] },

  setThinking: (v) => set({ thinking: v }),

  loadProviders: async () => {
    const rows = await queryAll<Omit<AIProvider, 'enabled'> & { enabled: number }>(
      'SELECT * FROM ai_providers ORDER BY created_at',
    )
    const storedProviders = rows.map((r) => ({ ...r, enabled: r.enabled === 1 }))
    const activeStored = storedProviders.find((p) => p.enabled)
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
      `INSERT INTO ai_providers (id, name, kind, api_key, base_url, enabled, created_at)
       VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind, api_key=excluded.api_key,
         base_url=excluded.base_url, enabled=excluded.enabled`,
      [id, p.name, p.kind, p.api_key, p.base_url ?? null, p.enabled ? 1 : 0, new Date().toISOString()],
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

  loadConversations: async () => {
    const convos = await queryAll<Conversation>('SELECT * FROM conversations ORDER BY updated_at DESC')
    set({ conversations: convos })
  },

  openConversation: async (id) => {
    if (id) {
      const messages = await queryAll<Message>(
        'SELECT * FROM messages WHERE conversation_id = ?1 ORDER BY created_at',
        [id],
      )
      set({ activeConversationId: id, messages })
    } else {
      const convId = crypto.randomUUID()
      const now = new Date().toISOString()
      await exec(
        'INSERT INTO conversations (id, title, created_at, updated_at) VALUES (?,?,?,?)',
        [convId, 'New discussion', now, now],
      )
      set({ activeConversationId: convId, messages: [] })
      await get().loadConversations()
    }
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
  },
}))
