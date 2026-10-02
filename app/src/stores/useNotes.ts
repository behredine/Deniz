// Notes store: reactive state for study notes and notebook selection.

import { create } from 'zustand'
import type { Note } from '../types'
import {
  getNotesForDocument,
  saveGeneratedNote,
  updateNote as updateNoteDb,
  deleteNote as deleteNoteDb,
  reorderNotes as reorderNotesDb,
} from '../lib/notes'

interface NotesState {
  notes: Note[]
  activeDocumentId: string | null
  selectedNoteIds: string[]
  loading: boolean
  error: string | null

  loadNotes: (documentId: string) => Promise<void>
  addNote: (data: Parameters<typeof saveGeneratedNote>[0]) => Promise<Note>
  editNote: (id: string, updates: Partial<Pick<Note, 'title' | 'content' | 'tags' | 'order_index'>>) => Promise<void>
  removeNote: (id: string) => Promise<void>
  reorder: (documentId: string, noteIds: string[]) => Promise<void>
  toggleSelectNote: (id: string) => void
  selectAllNotes: () => void
  deselectAllNotes: () => void
  setSelectedNoteIds: (ids: string[]) => void
}

export const useNotes = create<NotesState>((set, get) => ({
  notes: [],
  activeDocumentId: null,
  selectedNoteIds: [],
  loading: false,
  error: null,

  loadNotes: async (documentId: string) => {
    set({ loading: true, error: null, activeDocumentId: documentId })
    try {
      const list = await getNotesForDocument(documentId)
      set({
        notes: list,
        selectedNoteIds: list.map((n) => n.id), // select all by default
        loading: false,
      })
    } catch (e) {
      set({ error: e instanceof Error ? e.message : 'Failed to load notes', loading: false })
    }
  },

  addNote: async (data) => {
    const created = await saveGeneratedNote(data)
    if (get().activeDocumentId === data.documentId) {
      set((s) => ({
        notes: [...s.notes, created],
        selectedNoteIds: [...s.selectedNoteIds, created.id],
      }))
    }
    return created
  },

  editNote: async (id, updates) => {
    await updateNoteDb(id, updates)
    set((s) => ({
      notes: s.notes.map((n) => (n.id === id ? { ...n, ...updates, updated_at: new Date().toISOString() } : n)),
    }))
  },

  removeNote: async (id) => {
    await deleteNoteDb(id)
    set((s) => ({
      notes: s.notes.filter((n) => n.id !== id),
      selectedNoteIds: s.selectedNoteIds.filter((nid) => nid !== id),
    }))
  },

  reorder: async (documentId, noteIds) => {
    await reorderNotesDb(documentId, noteIds)
    const map = new Map(noteIds.map((id, idx) => [id, idx]))
    set((s) => ({
      notes: [...s.notes].sort((a, b) => (map.get(a.id) ?? 0) - (map.get(b.id) ?? 0)),
    }))
  },

  toggleSelectNote: (id) => {
    set((s) => ({
      selectedNoteIds: s.selectedNoteIds.includes(id)
        ? s.selectedNoteIds.filter((nid) => nid !== id)
        : [...s.selectedNoteIds, id],
    }))
  },

  selectAllNotes: () => {
    set((s) => ({ selectedNoteIds: s.notes.map((n) => n.id) }))
  },

  deselectAllNotes: () => {
    set({ selectedNoteIds: [] })
  },

  setSelectedNoteIds: (ids) => {
    set({ selectedNoteIds: ids })
  },
}))
