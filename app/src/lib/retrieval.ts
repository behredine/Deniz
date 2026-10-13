// Lightweight retrieval (spec §6 Layer 2, §25).
// Prioritizes: selected text > current page > current section > current chapter
// > keyword matches > semantic neighbors. Computes locally — no AI calls.

import { queryAll } from './db'
import { ensureDocumentIndexedById } from './importer'
import type { DocumentChunk, DocumentSection } from '../types'

export interface RetrievedContext {
  selectedText?: string
  pageText?: string
  sectionTitle?: string
  chapterTitle?: string
  chunks: string[]
}

export interface NodeCitation {
  page: number
  excerpt: string
}

export interface NodeContext {
  chunks: string[]
  citations: NodeCitation[]
  startPage?: number
  endPage?: number
}

// Retrieval deliberately stays inside the selected node's page range. This is
// used by the Knowledge Map drawer so node questions cannot silently broaden
// into whole-book retrieval.
export async function retrieveNodeContext(opts: {
  documentId: string
  startPage?: number
  endPage?: number
  sectionId?: string
  query?: string
  maxPages?: number
}): Promise<NodeContext> {
  await ensureDocumentIndexedById(opts.documentId)
  const limit = opts.maxPages ?? 12

  // An entry whose structure came from the AI's knowledge of the book has no
  // page range, so scoping to pages 1-12 would miss the chapter entirely. In
  // that case search the whole document by the caller's keywords instead.
  if (opts.startPage === undefined) {
    return retrieveWithoutPageRange(opts, limit)
  }

  const start = Math.max(1, opts.startPage)
  const end = Math.max(start, opts.endPage ?? start + 8)
  const pages = await queryAll<{ page_number: number; text: string }>(
    'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number LIMIT ?4',
    [opts.documentId, start, end, limit],
  )
  const queryWords = (opts.query ?? '').toLowerCase().split(/\s+/).filter((word) => word.length > 3)
  const ranked = [...pages].sort((a, b) => {
    const score = (text: string) => queryWords.reduce((n, word) => n + (text.toLowerCase().includes(word) ? 1 : 0), 0)
    return score(b.text) - score(a.text) || a.page_number - b.page_number
  })
  const selected = ranked.slice(0, limit)
  const citations = selected.map((page) => ({
    page: page.page_number,
    excerpt: page.text.replace(/\s+/g, ' ').trim().slice(0, 360),
  }))
  return {
    chunks: selected.map((page) => `[Page ${page.page_number}]\n${page.text.slice(0, 5200)}`),
    citations,
    startPage: start,
    endPage: end,
  }
}

/**
 * Whole-document keyword search used when an entry has no page range. Falls
 * back to reading from the front so the model is never given nothing.
 */
async function retrieveWithoutPageRange(
  opts: { documentId: string; query?: string },
  limit: number,
): Promise<NodeContext> {
  const words = Array.from(
    new Set((opts.query ?? '').toLowerCase().split(/\s+/).filter((word) => word.length > 3)),
  ).slice(0, 6)

  let pages: { page_number: number; text: string }[] = []
  if (words.length) {
    const where = words.map((_, index) => `text LIKE ?${index + 2}`).join(' OR ')
    pages = await queryAll<{ page_number: number; text: string }>(
      `SELECT page_number, text FROM document_pages
       WHERE document_id = ?1 AND (${where})
       ORDER BY page_number LIMIT ?${words.length + 2}`,
      [opts.documentId, ...words.map((word) => `%${word}%`), limit],
    )
  }
  if (pages.length === 0) {
    pages = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 ORDER BY page_number LIMIT ?2',
      [opts.documentId, limit],
    )
  }
  return {
    chunks: pages.map((page) => `[Page ${page.page_number}]\n${page.text.slice(0, 5200)}`),
    citations: pages.map((page) => ({
      page: page.page_number,
      excerpt: page.text.replace(/\s+/g, ' ').trim().slice(0, 360),
    })),
  }
}

export async function retrieveContext(opts: {
  documentId: string
  pageNumber?: number
  selectedText?: string
  sectionId?: string
  maxChunks?: number
  query?: string
}): Promise<RetrievedContext> {
  await ensureDocumentIndexedById(opts.documentId)
  const maxChunks = opts.maxChunks ?? 8
  const chunks: string[] = []
  let sectionTitle: string | undefined
  let chapterTitle: string | undefined

  const seen = new Set<string>()
  const push = (t: string) => {
    if (!t) return
    const k = t.slice(0, 60)
    if (seen.has(k)) return
    if (chunks.reduce((a, c) => a + c.length, 0) + t.length > 14000) return
    seen.add(k)
    chunks.push(t.slice(0, 6000))
  }

  // 1. Current page.
  let pageText: string | undefined
  if (opts.pageNumber) {
    const page = await queryAll<{ text: string; section_id?: string }>(
      'SELECT text, section_id FROM document_pages WHERE document_id = ?1 AND page_number = ?2',
      [opts.documentId, opts.pageNumber],
    )
    pageText = page[0]?.text
    if (pageText) push(pageText)
    const secId = page[0]?.section_id
    if (secId) {
      const sec = await queryAll<DocumentSection & { parent_title?: string }>(
        `SELECT s.title, p.title AS parent_title FROM document_sections s
         LEFT JOIN document_sections p ON p.id = s.parent_id
         WHERE s.id = ?1 AND s.document_id = ?2`,
        [secId, opts.documentId],
      )
      sectionTitle = sec[0]?.title
      chapterTitle = sec[0]?.parent_title
    }

    // 1.1 Neighboring pages around current page (indexed range lookup, <1ms)
    if (chunks.length < maxChunks) {
      const startPage = Math.max(1, opts.pageNumber - 2)
      const endPage = opts.pageNumber + 2
      const sibs = await queryAll<{ page_number: number; text: string }>(
        'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number >= ?2 AND page_number <= ?3 AND page_number != ?4 ORDER BY page_number',
        [opts.documentId, startPage, endPage, opts.pageNumber],
      )
      for (const s of sibs) {
        if (chunks.length >= maxChunks) break
        push(s.text)
      }
    }
  }

  // 1.5. Selected text is highest priority
  if (opts.selectedText && opts.selectedText.trim()) {
    push(opts.selectedText)
  }

  // 2. Keyword search on chunks only if we still need more context
  if (chunks.length < 3 && (opts.selectedText || opts.query)) {
    const keywords = extractKeywords(opts.selectedText ?? opts.query ?? '', 3)
    const whereParts: string[] = []
    const params: unknown[] = [opts.documentId]
    for (const kw of keywords) {
      whereParts.push('(text LIKE ?' + (params.length + 1) + ')')
      params.push(`%${kw}%`)
    }
    if (whereParts.length) {
      const sql = `SELECT text FROM document_chunks
        WHERE document_id = ?1 AND (${whereParts.join(' OR ')})
        ORDER BY chunk_index LIMIT ${Math.max(2, maxChunks - chunks.length)}`
      const hits = await queryAll<{ text: string }>(sql, params)
      for (const h of hits) {
        push(h.text)
      }
    }
  }

  // 3. Fallback if still empty
  if (chunks.length < 2) {
    const isFrontMatter = (t: string) =>
      /dedicated to|this book is dedicated|\bfor my (wife|husband|parents|children|family)\b|\bto my (wife|husband|parents|children|family)\b|in memory of|copyright\s*©|all rights reserved|isbn\s*[\d-]/i.test(t)
    const firstChunks = await queryAll<DocumentChunk>(
      'SELECT text FROM document_chunks WHERE document_id = ?1 ORDER BY chunk_index LIMIT ?2',
      [opts.documentId, maxChunks * 2],
    )
    for (const c of firstChunks) {
      if (chunks.length >= maxChunks) break
      if (!isFrontMatter(c.text)) push(c.text)
    }
  }

  return {
    selectedText: opts.selectedText,
    pageText,
    sectionTitle,
    chapterTitle,
    chunks,
  }
}

/**
 * Retrieves educational chapter context specifically for quizzes.
 * Always targets Chapter 1 (or the selected chapter) and rigorously excludes
 * book dedications, copyright notices, and intro front matter.
 */
export async function retrieveQuizContext(opts: {
  documentId: string
  sectionId?: string
  maxChunks?: number
}): Promise<RetrievedContext> {
  await ensureDocumentIndexedById(opts.documentId)
  const maxChunks = opts.maxChunks ?? 6
  const chunks: string[] = []
  let sectionTitle = 'Chapter 1'
  let chapterTitle: string | undefined

  const frontMatterRegex =
    /^(cover|title\b|copyright|dedication|table of contents|contents|brief contents|preface|foreword|acknowledg|about the author|author bio|praise|colophon|half title|front matter)/i

  const isFrontMatterText = (text: string) =>
    /dedicated to|this book is dedicated|\bfor my (wife|husband|parents|children|family)\b|\bto my (wife|husband|parents|children|family)\b|in memory of|copyright\s*©|all rights reserved|isbn\s*[\d-]/i.test(
      text,
    )

  // 1. If sectionId is specified, retrieve text specifically for that section
  if (opts.sectionId) {
    const sec = await queryAll<DocumentSection & { parent_title?: string }>(
      `SELECT s.*, p.title AS parent_title FROM document_sections s
       LEFT JOIN document_sections p ON p.id = s.parent_id
       WHERE s.id = ?1 AND s.document_id = ?2`,
      [opts.sectionId, opts.documentId],
    )
    if (sec[0]) {
      sectionTitle = sec[0].title
      chapterTitle = sec[0].parent_title
      if (sec[0].start_page && sec[0].end_page) {
        const pages = await queryAll<{ page_number: number; text: string }>(
          'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number LIMIT ?4',
          [opts.documentId, sec[0].start_page, sec[0].end_page, maxChunks],
        )
        for (const p of pages) {
          if (!isFrontMatterText(p.text)) chunks.push(p.text)
        }
      }
    }
  }

  // 2. If no section was specified or section had no pages: find Chapter 1 from document_sections
  if (chunks.length === 0) {
    const sections = await queryAll<DocumentSection>(
      'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index ASC',
      [opts.documentId],
    )
    // Find Chapter 1 or first substantive section that is NOT front matter
    const targetSection =
      sections.find((s) => /^(chapter\s*(0?1\b|one\b|i\b)|part\s*(0?1\b|one\b|i\b)|1[.\s])/i.test(s.title.trim())) ??
      sections.find((s) => !frontMatterRegex.test(s.title.trim()) && ((s.end_page ?? 0) >= (s.start_page ?? 0))) ??
      sections.find((s) => !frontMatterRegex.test(s.title.trim()))

    if (targetSection) {
      sectionTitle = targetSection.title
      if (targetSection.start_page && targetSection.end_page) {
        const pages = await queryAll<{ page_number: number; text: string }>(
          'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number LIMIT ?4',
          [opts.documentId, targetSection.start_page, targetSection.end_page, maxChunks],
        )
        for (const p of pages) {
          if (!isFrontMatterText(p.text)) chunks.push(p.text)
        }
      }
    }
  }

  // 3. If still empty, search document_pages for the start of Chapter 1, skipping front matter
  if (chunks.length === 0) {
    const firstPages = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number <= 35 ORDER BY page_number ASC',
      [opts.documentId],
    )

    // Locate the first chapter page
    let startPage = 1
    let foundExplicit = false
    for (const p of firstPages) {
      if (/chapter\s*(0?1\b|one\b|i\b)|part\s*(0?1\b|one\b|i\b)/i.test(p.text) && !/table of contents/i.test(p.text)) {
        startPage = p.page_number
        foundExplicit = true
        break
      }
    }

    if (!foundExplicit) {
      // Find first page that has substantive text and is not front matter
      for (const p of firstPages) {
        if (!isFrontMatterText(p.text) && !/table of contents|^contents\b/i.test(p.text) && p.text.trim().length > 300) {
          startPage = p.page_number
          break
        }
      }
    }

    const pages = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number >= ?2 ORDER BY page_number LIMIT ?3',
      [opts.documentId, startPage, maxChunks],
    )
    for (const p of pages) {
      if (!isFrontMatterText(p.text)) chunks.push(p.text)
    }
  }

  // 4. Absolute fallback: chunks from document_chunks that don't have dedication or copyright
  if (chunks.length === 0) {
    const allChunks = await queryAll<DocumentChunk>(
      'SELECT text FROM document_chunks WHERE document_id = ?1 ORDER BY chunk_index LIMIT ?2',
      [opts.documentId, maxChunks * 3],
    )
    for (const c of allChunks) {
      if (chunks.length >= maxChunks) break
      if (!isFrontMatterText(c.text)) chunks.push(c.text)
    }
  }

  return {
    sectionTitle,
    chapterTitle,
    chunks: chunks.slice(0, maxChunks),
  }
}

function extractKeywords(text: string, n: number): string[] {
  const stop = new Set([
    'the', 'and', 'this', 'that', 'with', 'from', 'for', 'are', 'you', 'what',
    'why', 'how', 'can', 'was', 'were', 'have', 'has', 'its', 'about', 'into',
    'which', 'does', 'will', 'where', 'when', 'their', 'they', 'there', 'these',
    'those', 'also', 'other', 'more', 'most', 'than', 'then', 'been', 'being',
  ])
  const words = text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter(Boolean)
  const freq = new Map<string, number>()
  for (const w of words) {
    if (stop.has(w) || w.length < 4) continue
    freq.set(w, (freq.get(w) ?? 0) + 1)
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([w]) => w)
}

/**
 * Retrieves context for a quiz based on a user-provided topic, chapter, unit, or page range.
 */
export async function retrieveQuizTopicContext(opts: {
  documentId: string
  topic?: string
  sectionId?: string
  maxChunks?: number
}): Promise<RetrievedContext & { detectedPages?: string }> {
  await ensureDocumentIndexedById(opts.documentId)
  const maxChunks = opts.maxChunks ?? 8
  const chunks: string[] = []
  const topicTrimmed = (opts.topic ?? '').trim()
  let title = topicTrimmed || 'Chapter 1'
  let detectedPages: string | undefined

  const isFrontMatterText = (text: string) =>
    /dedicated to|this book is dedicated|\bfor my (wife|husband|parents|children|family)\b|\bto my (wife|husband|parents|children|family)\b|in memory of|copyright\s*©|all rights reserved|isbn\s*[\d-]/i.test(
      text,
    )

  // 1. Explicit page range: "pages 10-25", "p. 14-20", "page 40"
  const rangeMatch = topicTrimmed.match(/(?:pages?|p\.?)\s*(\d+)(?:\s*(?:-|to)\s*(\d+))?/i)
  if (rangeMatch) {
    const startP = parseInt(rangeMatch[1], 10)
    const endP = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : startP + 4
    const fromP = Math.max(1, Math.min(startP, endP))
    const toP = Math.max(fromP, Math.max(startP, endP))
    const pages = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number LIMIT ?4',
      [opts.documentId, fromP, toP, maxChunks],
    )
    for (const p of pages) {
      if (p.text.trim()) chunks.push(p.text)
    }
    if (chunks.length > 0) {
      detectedPages = `Pages ${fromP}–${toP}`
      return { sectionTitle: title, chunks, detectedPages }
    }
  }

  // 2. Explicit chapter / unit pattern: "Chapter 3", "Unit 2", "Chapter IV"
  const chMatch = topicTrimmed.match(/(?:chapter|unit|section|part)\s*([0-9ivxlcdm]+)/i)
  if (chMatch) {
    const searchPattern = `%${chMatch[0]}%`
    const hits = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND text LIKE ?2 ORDER BY page_number ASC LIMIT 1',
      [opts.documentId, searchPattern],
    )
    if (hits[0]) {
      const startP = hits[0].page_number
      const pages = await queryAll<{ page_number: number; text: string }>(
        'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND page_number BETWEEN ?2 AND ?3 ORDER BY page_number LIMIT ?4',
        [opts.documentId, startP, startP + maxChunks - 1, maxChunks],
      )
      for (const p of pages) {
        if (!isFrontMatterText(p.text)) chunks.push(p.text)
      }
      if (chunks.length > 0) {
        detectedPages = `Pages ${startP}–${startP + pages.length - 1}`
        return { sectionTitle: title, chunks, detectedPages }
      }
    }
  }

  // 3. Keyword-based search for topics e.g. "Photosynthesis", "Derivatives", "Thermodynamics"
  if (topicTrimmed) {
    const keywords = extractKeywords(topicTrimmed, 5)
    if (keywords.length > 0) {
      const whereParts = keywords.map((_, idx) => `text LIKE ?${idx + 2}`)
      const params: unknown[] = [opts.documentId, ...keywords.map((k) => `%${k}%`)]
      const matches = await queryAll<{ page_number: number; text: string }>(
        `SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND (${whereParts.join(' OR ')}) ORDER BY page_number ASC LIMIT 30`,
        params,
      )
      // Rank pages by keyword density
      const scored = matches
        .map((m) => {
          const lower = m.text.toLowerCase()
          const count = keywords.reduce((sum, kw) => sum + (lower.split(kw).length - 1), 0)
          return { ...m, count }
        })
        .filter((m) => m.count > 0)
        .sort((a, b) => b.count - a.count)

      for (const item of scored.slice(0, maxChunks)) {
        if (!isFrontMatterText(item.text)) chunks.push(item.text)
      }
      if (chunks.length > 0) {
        return { sectionTitle: title, chunks }
      }
    }
  }

  // 4. Fallback to existing retrieveQuizContext
  return retrieveQuizContext({
    documentId: opts.documentId,
    sectionId: opts.sectionId,
    maxChunks,
  })
}
