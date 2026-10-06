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

  // Fast concurrent page extraction in parallel batches
  const BATCH_SIZE = 16
  for (let start = 1; start <= doc.numPages; start += BATCH_SIZE) {
    const end = Math.min(doc.numPages, start + BATCH_SIZE - 1)
    const batchPromises: Promise<ParsedPage>[] = []
    for (let pNum = start; pNum <= end; pNum++) {
      batchPromises.push((async (pageNumber) => {
        try {
          const page = await doc.getPage(pageNumber)
          const content = await page.getTextContent()
          const lines = content.items
            .map((it: unknown) => ('str' in (it as { str?: string }) ? (it as { str: string }).str : ''))
            .join('\n')
          return {
            page_number: pageNumber,
            text: clean(lines),
          }
        } catch {
          return { page_number: pageNumber, text: '' }
        }
      })(pNum))
    }
    const batch = await Promise.all(batchPromises)
    pages.push(...batch)
  }

  const title =
    (meta?.info as Record<string, unknown>)?.Title ||
    (meta?.info as Record<string, unknown>)?.title ||
    ''
  const author =
    (meta?.info as Record<string, unknown>)?.Author ||
    (meta?.info as Record<string, unknown>)?.author ||
    undefined

  // Chapter detection is bypassed for instantaneous document importing
  const sections: ParsedSection[] = []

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

