// PDF parser using pdf.js (renders via canvas + extracts text per page).

import * as pdfjsLib from 'pdfjs-dist'
import type { ParsedDocument, ParsedPage, ParsedSection } from './common'
import { clean, countWords } from './common'

let workerReady = false

async function ensureWorker() {
  if (workerReady) return
  const pdfjsWorker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker.default
  workerReady = true
}

export async function parsePdf(file: File | ArrayBuffer): Promise<ParsedDocument> {
  await ensureWorker()
  const data =
    file instanceof File ? await file.arrayBuffer() : (file as ArrayBuffer)
  const doc = await pdfjsLib.getDocument({ data }).promise

  const pages: ParsedPage[] = []
  const meta = await doc.getMetadata().catch(() => null)

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    const lines = content.items
      .map((it: unknown) => ('str' in (it as { str?: string }) ? (it as { str: string }).str : ''))
      .join('\n')
    pages.push({
      page_number: i,
      text: clean(lines),
    })
  }

  const title =
    (meta?.info as Record<string, unknown>)?.Title ||
    (meta?.info as Record<string, unknown>)?.title ||
    ''
  const author =
    (meta?.info as Record<string, unknown>)?.Author ||
    (meta?.info as Record<string, unknown>)?.author ||
    undefined

  const sections = await extractPdfOutline(doc)

  return {
    title: clean(String(title || 'Untitled')),
    author: author ? clean(String(author)) : undefined,
    pages,
    sections,
    chunks: [],
    word_count: pages.reduce((a, p) => a + countWords(p.text), 0),
    language: (meta?.info as Record<string, unknown>)?.Language as string | undefined,
  }
}

async function extractPdfOutline(doc: pdfjsLib.PDFDocumentProxy): Promise<ParsedSection[]> {
  const outline = await doc.getOutline().catch(() => null)
  if (!outline || outline.length === 0) return []
  const sections: ParsedSection[] = []

  const walk = async (items: unknown[], level: number, parentTitle?: string): Promise<void> => {
    for (const raw of items) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as { title?: unknown; dest?: unknown; items?: unknown[] }
      const title = typeof item.title === 'string' ? clean(item.title) : ''
      if (!title) continue
      let startPage: number | undefined
      try {
        const destination = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest
        if (Array.isArray(destination) && destination[0]) startPage = (await doc.getPageIndex(destination[0])) + 1
      } catch {
        // Some outline entries contain named destinations that PDF.js cannot resolve.
      }
      sections.push({
        title,
        level,
        depth: level,
        start_page: startPage,
        parent_id: parentTitle,
        order_index: sections.length,
        start_offset: Math.max(0, (startPage ?? 1) - 1),
        end_offset: Math.max(0, (startPage ?? 1) - 1),
        word_count: 0,
      })
      if (Array.isArray(item.items) && item.items.length > 0) await walk(item.items, level + 1, title)
    }
  }

  await walk(outline as unknown[], 1)
  for (let i = 0; i < sections.length; i++) {
    const next = sections[i + 1]
    sections[i].end_page = next?.start_page ? Math.max(sections[i].start_page ?? 1, next.start_page - 1) : undefined
  }
  return sections
}
