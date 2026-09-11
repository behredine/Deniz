// Lightweight retrieval (spec §6 Layer 2, §25).
// Prioritizes: selected text > current page > current section > current chapter
// > keyword matches > semantic neighbors. Computes locally — no AI calls.

import { queryAll } from './db'
import type { DocumentChunk, DocumentSection } from '../types'

export interface RetrievedContext {
  selectedText?: string
  pageText?: string
  sectionTitle?: string
  chapterTitle?: string
  chunks: string[]
}

export async function retrieveContext(opts: {
  documentId: string
  pageNumber?: number
  selectedText?: string
  sectionId?: string
  maxChunks?: number
  query?: string
}): Promise<RetrievedContext> {
  const maxChunks = opts.maxChunks ?? 8
  const chunks: string[] = []
  let sectionTitle: string | undefined
  let chapterTitle: string | undefined

  // 1. Current page.
  let pageText: string | undefined
  if (opts.pageNumber) {
    const page = await queryAll<{ text: string; section_id?: string }>(
      'SELECT text, section_id FROM document_pages WHERE document_id = ?1 AND page_number = ?2',
      [opts.documentId, opts.pageNumber],
    )
    pageText = page[0]?.text
    if (pageText) chunks.push(pageText)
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
  }

  const seen = new Set<string>()
  const push = (t: string) => {
    const k = t.slice(0, 60)
    if (seen.has(k)) return
    if (chunks.reduce((a, c) => a + c.length, 0) + t.length > 14000) return
    seen.add(k)
    chunks.push(t.slice(0, 6000))
  }

  // 1.5. Selected text is highest priority already included if == page, but
  // use selection keywords to pull neighbors below.

  // 2. Keyword search on chunks/pages.
  const keywords = extractKeywords(opts.selectedText ?? opts.query ?? '', 4)
  const whereParts: string[] = []
  const params: unknown[] = [opts.documentId]
  for (const kw of keywords) {
    whereParts.push('(text LIKE ?' + (params.length + 1) + ')')
    params.push(`%${kw}%`)
  }
  if (whereParts.length) {
    const sql = `SELECT page_number, text FROM document_pages
      WHERE document_id = ?1 AND (${whereParts.join(' OR ')})
      ORDER BY page_number LIMIT ${Math.max(2, maxChunks - chunks.length)}`
    const hits = await queryAll<{ page_number: number; text: string }>(sql, params)
    for (const h of hits) {
      if (opts.pageNumber && h.page_number === opts.pageNumber) continue
      push(h.text)
    }
  }

  // 3. Neighboring pages around the current one.
  if (opts.pageNumber && chunks.length < maxChunks) {
    const sibs = await queryAll<{ page_number: number; text: string }>(
      'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND ABS(page_number - ?2) BETWEEN 1 AND 3 ORDER BY ABS(page_number - ?2) LIMIT ?3',
      [opts.documentId, opts.pageNumber, maxChunks - chunks.length],
    )
    for (const s of sibs) push(s.text)
  }

  // 4. Section-scoped fallback.
  if (chunks.length < 3) {
    const firstChunks = await queryAll<DocumentChunk>(
      'SELECT text FROM document_chunks WHERE document_id = ?1 ORDER BY chunk_index LIMIT ?2',
      [opts.documentId, maxChunks],
    )
    for (const c of firstChunks) push(c.text)
  }

  return {
    selectedText: opts.selectedText,
    pageText,
    sectionTitle,
    chapterTitle,
    chunks,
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