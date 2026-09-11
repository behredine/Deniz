// Library state: document list, import pipeline status.

import { create } from 'zustand'
import type { Document } from '../types'

interface ImportTask {
  id: string
  name: string
  stage: string
  progress: number
  error?: string
}

interface LibraryState {
  documents: Document[]
  tasks: Record<string, ImportTask>
  loading: boolean
  refresh: () => Promise<void>
  updateTask: (id: string, patch: Partial<ImportTask>) => void
  upsertDocument: (doc: Document) => void
}

export const useLibrary = create<LibraryState>((set) => ({
  documents: [],
  tasks: {},
  loading: false,

  refresh: async () => {
    set({ loading: true })
    try {
      const { queryAll } = await import('../lib/db')
      const docs = await queryAll<Document>('SELECT * FROM documents ORDER BY updated_at DESC')
      set({ documents: docs, loading: false })
    } catch (e) {
      console.error('refresh failed', e)
      set({ loading: false })
    }
  },

  updateTask: (id, patch) => {
    set((s) => ({
      tasks: { ...s.tasks, [id]: { ...(s.tasks[id] ?? { name: '', stage: '', progress: 0 }), ...patch } },
    }))
  },

  upsertDocument: (doc) => {
    set((s) => {
      const idx = s.documents.findIndex((d) => d.id === doc.id)
      const docs = [...s.documents]
      if (idx >= 0) docs[idx] = doc
      else docs.unshift(doc)
      return { documents: docs }
    })
  },
}))