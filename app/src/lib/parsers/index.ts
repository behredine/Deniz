// Unified document ingestion pipeline: detect format, parse, then build
// sections/chunks. Deterministic processing only — no AI at this stage.

import type { DocFormat } from '../../types'
import type { ParsedDocument } from './common'
import { buildChunks, inferSections, countWords } from './common'
import { parsePdf } from './pdf'
import { parseEpub } from './epub'
import { parseDocx } from './docx'
import { parsePptx } from './pptx'
import { parseTxt } from './txt'

export type { ParsedDocument, ParsedPage, ParsedSection, ParsedChunk } from './common'

export function detectFormat(fileName: string): DocFormat | null {
  const ext = fileName.split('.').pop()?.toLowerCase()
  switch (ext) {
    case 'pdf':
      return 'pdf'
    case 'epub':
      return 'epub'
    case 'docx':
      return 'docx'
    case 'pptx':
      return 'pptx'
    case 'txt':
      return 'txt'
    default:
      return null
  }
}

export async function ingestDocument(file: File, title?: string): Promise<ParsedDocument> {
  const fmt = detectFormat(file.name)
  if (!fmt) throw new Error(`Unsupported format: ${file.name}`)

  let parsed: ParsedDocument
  switch (fmt) {
    case 'pdf':
      parsed = await parsePdf(file)
      break
    case 'epub':
      parsed = await parseEpub(file)
      break
    case 'docx':
      parsed = await parseDocx(file)
      break
    case 'pptx':
      parsed = await parsePptx(file)
      break
    case 'txt':
      parsed = await parseTxt(file, title)
      break
  }

  // Structural analysis (deterministic).
  const structural = parsed.sections.length > 0
    ? { sections: parsed.sections, pageToSection: mapPagesToSections(parsed.pages, parsed.sections) }
    : inferSections(parsed.pages)
  const { sections, pageToSection } = structural
  const chunks = buildChunks(parsed.pages, sections)

  // Recalculate word count from actual extracted text.
  const word_count = parsed.pages.reduce((a, p) => a + countWords(p.text), 0)

  return {
    ...parsed,
    title: parsed.title === 'Untitled' && title ? title : parsed.title,
    sections,
    chunks,
    word_count,
    pages: parsed.pages.map((p, i) => ({
      ...p,
      section_id: pageToSection.get(p.page_number) ?? sections.find((s) => i >= s.start_offset)?.title,
    })),
  }
}

function mapPagesToSections(pages: ParsedDocument['pages'], sections: ParsedDocument['sections']): Map<number, string> {
  const result = new Map<number, string>()
  for (const page of pages) {
    const candidates = sections.filter((section) => (section.start_page ?? 1) <= page.page_number)
    const section = candidates[candidates.length - 1]
    if (section) result.set(page.page_number, section.title)
  }
  return result
}

export async function ingestFromBuffer(
  buffer: ArrayBuffer,
  name: string,
  type: string,
  title?: string,
): Promise<ParsedDocument> {
  const file = new File([buffer], name, { type })
  return ingestDocument(file, title)
}
