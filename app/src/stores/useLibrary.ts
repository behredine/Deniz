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
  scanning: boolean
  refresh: () => Promise<void>
  rescan: (resetDismissed?: boolean) => Promise<number>
  updateTask: (id: string, patch: Partial<ImportTask>) => void
  upsertDocument: (doc: Document) => void
}

const ORDER_BY_SQL = `SELECT * FROM documents ORDER BY CASE WHEN last_opened_at IS NOT NULL OR last_page > 1 THEN 0 ELSE 1 END ASC, COALESCE(last_opened_at, updated_at) DESC`

let initialScanDone = false

export const useLibrary = create<LibraryState>((set) => ({
  documents: [],
  tasks: {},
  loading: false,
  scanning: false,

  refresh: async () => {
    set({ loading: true })
    try {
      const { queryAll } = await import('../lib/db')
      const docs = await queryAll<Document>(ORDER_BY_SQL)
      set({ documents: docs, loading: false })

      // Automatically detect available PDFs on the computer
      set({ scanning: true })
      const { scanAndSyncLocalPdfs } = await import('../lib/importer')
      const added = await scanAndSyncLocalPdfs()
      initialScanDone = true
      if (added > 0 || docs.length === 0) {
        const syncedDocs = await queryAll<Document>(ORDER_BY_SQL)
        set({ documents: syncedDocs, scanning: false })
      } else {
        set({ scanning: false })
      }
    } catch (e) {
      console.error('refresh failed', e)
      set({ loading: false, scanning: false })
    }
  },

  rescan: async (resetDismissed = false) => {
    set({ scanning: true })
    try {
      const { scanAndSyncLocalPdfs } = await import('../lib/importer')
      const added = await scanAndSyncLocalPdfs({ resetDismissed })
      const { queryAll } = await import('../lib/db')
      const docs = await queryAll<Document>(ORDER_BY_SQL)
      set({ documents: docs, scanning: false })
      return added
    } catch (e) {
      console.error('rescan failed', e)
      set({ scanning: false })
      return 0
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
void initialScanDone