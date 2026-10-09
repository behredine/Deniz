// Reader state: current document, page, sections, visits, session.

import { create } from 'zustand'
import type { Document, DocumentPage, DocumentSection } from '../types'
import { queryAll } from '../lib/db'

interface ReaderState {
  document: Document | null
  pages: DocumentPage[]
  sections: DocumentSection[]
  currentPage: number
  currentSectionId: string | null
  distractionFree: boolean
  outlineOpen: boolean
  panelOpen: boolean
  panelFullscreen: boolean
  sessionId: string | null
  pageEnteredAt: number
  lastPageStay: number
  openDocument: (doc: Document) => Promise<void>
  closeDocument: () => void
  setPage: (page: number) => void
  gotoSection: (sectionId: string) => void
  setDistraction: (b: boolean) => void
  setOutline: (b: boolean) => void
  setPanel: (b: boolean) => void
  setPanelFullscreen: (b: boolean) => void
  selectedTextForTutor: string | null
  focusTutorTrigger: number
  setSelectedTextForTutor: (text: string | null) => void
  askDeniz: (text: string) => void
  recordVisit: () => Promise<void>
}

export const useReader = create<ReaderState>((set, get) => ({
  document: null,
  pages: [],
  sections: [],
  currentPage: 1,
  currentSectionId: null,
  distractionFree: false,
  outlineOpen: false,
  panelOpen: false,
  panelFullscreen: false,
  selectedTextForTutor: null,
  focusTutorTrigger: 0,
  sessionId: null,
  pageEnteredAt: Date.now(),
  lastPageStay: 0,

  openDocument: async (doc) => {
    const [pages, sections] = await Promise.all([
      queryAll<DocumentPage>(
        'SELECT * FROM document_pages WHERE document_id = ?1 ORDER BY page_number',
        [doc.id],
      ),
      queryAll<DocumentSection>(
        'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
        [doc.id],
      ),
    ])
    void get().recordVisit()
    const sessionId = crypto.randomUUID()
    const { exec, timestamp } = await import('../lib/db')
    await exec(
      `INSERT INTO study_sessions (id, document_id, started_at, duration_s) VALUES (?,?,?,0)`,
      [sessionId, doc.id, timestamp()],
    )
    const prevDoc = get().document
    const cachedPageStr = typeof localStorage !== 'undefined' ? localStorage.getItem('deniz_last_page_' + doc.id) : null
    const cachedPage = cachedPageStr ? Number.parseInt(cachedPageStr, 10) : 0
    const savedPage = (cachedPage > 0)
      ? cachedPage
      : ((prevDoc?.id === doc.id && get().currentPage > 1) ? get().currentPage : (doc.last_page || 1))
    const startPage = Math.min(savedPage, Math.max(1, pages.length))
    doc.last_page = startPage
    const currentSectionId = findSectionForPage(sections, startPage)

    const savedPanelOpen = (() => {
      if (typeof localStorage === 'undefined') return prevDoc?.id === doc.id ? get().panelOpen : false
      const perDoc = localStorage.getItem('deniz_panel_open_' + doc.id)
      if (perDoc !== null) return perDoc === '1'
      const globalLast = localStorage.getItem('deniz_reader_panel_open')
      if (globalLast !== null) return globalLast === '1'
      return prevDoc?.id === doc.id ? get().panelOpen : false
    })()

    const savedOutlineOpen = (() => {
      if (typeof localStorage === 'undefined') return prevDoc?.id === doc.id ? get().outlineOpen : false
      const perDoc = localStorage.getItem('deniz_outline_open_' + doc.id)
      if (perDoc !== null) return perDoc === '1'
      return prevDoc?.id === doc.id ? get().outlineOpen : false
    })()

    set({
      document: doc,
      pages,
      sections,
      currentPage: startPage,
      sessionId,
      currentSectionId,
      pageEnteredAt: Date.now(),
      lastPageStay: 0,
      outlineOpen: savedOutlineOpen,
      panelOpen: savedPanelOpen,
      panelFullscreen: false,
    })
  },

  closeDocument: () => {
    void get().recordVisit()
    set({ document: null, pages: [], sections: [], sessionId: null, panelOpen: false, panelFullscreen: false })
  },

  setPage: (page) => {
    const { pages, sections, pageEnteredAt } = get()
    if (!pages.length) return
    const clamped = Math.min(pages.length, Math.max(1, page))
    const stay = Date.now() - pageEnteredAt
    set({ lastPageStay: stay, currentPage: clamped, pageEnteredAt: Date.now() })
    const currentSectionId = findSectionForPage(sections, clamped)
    set({ currentSectionId })
    void get().recordVisit()
    const doc = get().document
    if (doc) {
      doc.last_page = clamped
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem('deniz_last_page_' + doc.id, String(clamped))
          localStorage.setItem('deniz_last_document_id', doc.id)
        } catch {}
      }
      // Persist the last position to the DB without replacing the in-memory
      // document object: recreating it changes its identity and causes any
      // effect keyed on the document to re-run (e.g. re-loading the file blob).
      const { exec, timestamp } = await_import()
      void exec('UPDATE documents SET last_page = ?1, last_opened_at = ?2, updated_at = ?2 WHERE id = ?3', [
        clamped,
        timestamp(),
        doc.id,
      ])
    }
  },

  gotoSection: (sectionId) => {
    const s = get().sections.find((x) => x.id === sectionId)
    if (s?.start_page) get().setPage(s.start_page)
  },

  setDistraction: (b) => set({ distractionFree: b }),
  setOutline: (b) => {
    const doc = get().document
    if (typeof localStorage !== 'undefined' && doc) {
      try {
        localStorage.setItem('deniz_outline_open_' + doc.id, b ? '1' : '0')
      } catch {}
    }
    set({ outlineOpen: b })
  },
  setPanel: (b) => {
    const doc = get().document
    if (typeof localStorage !== 'undefined') {
      try {
        if (doc) localStorage.setItem('deniz_panel_open_' + doc.id, b ? '1' : '0')
        localStorage.setItem('deniz_reader_panel_open', b ? '1' : '0')
      } catch {}
    }
    set({ panelOpen: b, panelFullscreen: false })
  },
  setPanelFullscreen: (b) => set({ panelFullscreen: b }),
  setSelectedTextForTutor: (text) => set({ selectedTextForTutor: text }),
  askDeniz: (text) => {
    const doc = get().document
    if (typeof localStorage !== 'undefined') {
      try {
        if (doc) localStorage.setItem('deniz_panel_open_' + doc.id, '1')
        localStorage.setItem('deniz_reader_panel_open', '1')
      } catch {}
    }
    set({
      panelOpen: true,
      selectedTextForTutor: text,
      focusTutorTrigger: Date.now(),
    })
  },

  recordVisit: async () => {
    const { document, sessionId, pageEnteredAt, lastPageStay, currentPage } = get()
    if (!document) return
    if (lastPageStay === 0 && Date.now() - pageEnteredAt < 800) return
    const stay = lastPageStay || Date.now() - pageEnteredAt
    const { exec, timestamp } = await import('../lib/db')
    await exec(
      'INSERT INTO page_visits (id, document_id, page_number, session_id, entered_at, duration_ms, scroll_activity, check_done) VALUES (?,?,?,?,?,?,?,0)',
      [crypto.randomUUID(), document.id, currentPage || document.last_page, sessionId, timestamp(), stay, null],
    ).catch(() => {})
    if (sessionId) {
      await exec('UPDATE study_sessions SET duration_s = duration_s + ?1 WHERE id = ?2', [
        Math.floor(stay / 1000),
        sessionId,
      ]).catch(() => {})
    }
    set({ pageEnteredAt: Date.now(), lastPageStay: 0 })
  },
}))

function findSectionForPage(sections: DocumentSection[], page: number): string | null {
  let found: string | null = null
  for (const s of sections) {
    if (s.start_page !== undefined && s.start_page <= page) found = s.id
  }
  return found
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function await_import(): { exec: (sql: string, params: unknown[]) => Promise<unknown>; timestamp: () => string } {
  return {
    exec: (sql, params) =>
      import('../lib/db').then((m) => m.exec(sql, params as [])),
    timestamp: () => new Date().toISOString(),
  }
}