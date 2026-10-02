// Parsing utilities: PDF, EPUB, DOCX, PPTX, TXT.
// Each parser yields { pages, sections, chunks, metadata }.

export interface ParsedDocument {
  title: string
  author?: string
  pages: ParsedPage[]
  sections: ParsedSection[]
  chunks: ParsedChunk[]
  word_count: number
  language?: string
}

export interface ParsedPage {
  page_number: number
  text: string
  section_id?: string
}

export interface ParsedSection {
  title: string
  level: number
  depth: number
  start_page?: number
  end_page?: number
  parent_id?: string
  order_index: number
  start_offset: number
  end_offset: number
  word_count: number
}

export interface ParsedChunk {
  section_id?: string
  page_number?: number
  chunk_index: number
  text: string
}

function clean(text: string): string {
  return text
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function countWords(text: string): number {
  const m = text.match(/[\w\d'-]+/g)
  return m ? m.length : 0
}

export function buildChunks(
  pages: ParsedPage[],
  sections: ParsedSection[],
  chunkSize = 1200,
): ParsedChunk[] {
  const chunks: ParsedChunk[] = []
  const sectionAt = (page: number) => {
    let sec: ParsedSection | undefined
    for (const s of sections) {
      if (s.start_page !== undefined && s.start_page <= page) sec = s
    }
    return sec
  }
  for (const page of pages) {
    const text = clean(page.text)
    if (!text) continue
    const words = text.split(/\s+/)
    let buffer: string[] = []
    let index = 0
    for (const w of words) {
      buffer.push(w)
      if (buffer.join(' ').length >= chunkSize) {
        chunks.push({
          section_id: sectionAt(page.page_number)?.title,
          page_number: page.page_number,
          chunk_index: index++,
          text: buffer.join(' '),
        })
        buffer = []
      }
    }
    if (buffer.length) {
      chunks.push({
        section_id: sectionAt(page.page_number)?.title,
        page_number: page.page_number,
        chunk_index: index++,
        text: buffer.join(' '),
      })
    }
  }
  return chunks
}

export { clean, countWords }

/**
 * Normalises a heading line: strips dot leaders and any trailing page number,
 * so a heading copied out of a printed contents page reads cleanly. Shared by
 * the text heuristic and the EPUB/DOCX parsers so titles stay consistent.
 */
export function cleanHeadingText(raw: string): string {
  return raw
    .replace(/[.…·]{2,}\s*(?:\d{1,4}|[ivxlcdm]{1,7})\s*$/i, '')
    .replace(/[.…·]\s*\d{1,4}\s*$/, '')
    .replace(/[.…·]{2,}/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * Last-resort structure for formats with no real outline (plain text, or a PDF
 * with no bookmarks). Reads headings out of the page text.
 */
export function inferSections(
  pages: ParsedPage[],
): { sections: ParsedSection[]; pageToSection: Map<number, string> } {
  const sections: ParsedSection[] = []
  const pageToSection = new Map<number, string>()

  const headingRe = /^(chapter|part|section|unit|[0-9]+(\.[0-9]+)*)[\s.\-–:]*\s*(.{2,120})$/i
  const numberedRe = /^\d+(?:\.\d+)+\s+.{2,120}$/
  const chapterWordRe = /^(chapter|part|unit|module|introduction|preface|conclusion|appendix|references|summary|bibliography|glossary|foreword|acknowledg)\b/i
  const numberedHeadingRe = /^\d+\s+[A-Z][^.!?]{3,90}$/

  for (const page of pages) {
    const text = clean(page.text)
    const lines = text.split('\n').map((line) => line.trim())

    // Scan the whole page, not just its opening lines: chapters often start
    // mid-page and a page can carry several headings.
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li]
      if (!line || line.length > 120) continue

      // A heading must be followed by prose or another heading; a short line in
      // the middle of a paragraph is body text, not a heading.
      const next = lines.slice(li + 1).find((candidate) => candidate.length > 0)
      const isLastLine = !next
      const sentenceLike = /[.!?]\s*$/.test(line) && !headingRe.test(line) && !numberedRe.test(line)
      if (sentenceLike) continue
      // Headings are sparse; cap them per page so body text is not promoted.
      if (sections.filter((s) => s.start_page === page.page_number).length >= 4) break

      const explicit = headingRe.test(line)
      const numbered = numberedRe.test(line)
      const chapterWord = chapterWordRe.test(line)
      const shortTitle = !explicit && !numbered && line.length < 60 && countWords(line) < 8
      if (!explicit && !numbered && !chapterWord && !shortTitle) continue
      // A bare short line only counts when it opens the page or follows a gap.
      if (shortTitle && li > 3 && !isLastLine && lines[li - 1]?.length) continue
      if (numberedHeadingRe.test(line) && !chapterWord) continue
      if (/^\d+\s*$/.test(line)) continue

      // Keep the whole heading line: "Chapter 1: Real Opening" is the title a
      // reader expects, not just the trailing text after the number.
      const title = cleanHeadingText(line)
      if (title.length < 3) continue
      if (sections.some((s) => s.start_page === page.page_number && s.title.toLowerCase() === title.toLowerCase())) {
        continue
      }

      const isChapter = chapterWord || (explicit && !numbered) || numberedHeadingRe.test(line)
      const level = isChapter ? 1 : 2
      sections.push({
        title,
        level,
        depth: level,
        start_page: page.page_number,
        order_index: sections.length,
        start_offset: page.page_number,
        end_offset: page.page_number,
        word_count: 0,
      })
      pageToSection.set(page.page_number, title)
    }
  }

  // Backfill end pages + word counts.
  let prev: ParsedSection | null = null
  for (const s of sections) {
    if (prev) {
      prev.end_page = (s.start_page ?? 1) - 1
      prev.end_offset = s.start_offset - 1
    }
    prev = s
  }
  if (prev) {
    prev.end_page = pages.length
    prev.end_offset = pages.length - 1
  }

  // Assign each page to the last heading before it.
  let current: ParsedSection | undefined
  for (const p of pages) {
    const own = pageToSection.get(p.page_number)
    if (own) current = sections.find((s) => s.title === own)
    if (current) {
      current.word_count += countWords(p.text)
      if (!pageToSection.has(p.page_number)) pageToSection.set(p.page_number, current.title)
    }
  }

  // Build parent links by level.
  const stack: ParsedSection[] = []
  for (const s of sections) {
    while (stack.length && stack[stack.length - 1].level >= s.level) stack.pop()
    s.parent_id = stack.length ? stack[stack.length - 1].title : undefined
    stack.push(s)
  }

  return { sections, pageToSection }
}

export function stripHtmlToText(html: string): string {
  const tmp = document.createElement('div')
  tmp.innerHTML = html
  const text = tmp.textContent ?? tmp.innerText ?? ''
  return clean(text)
}

export function escapeXml(s: string): string {
  return s.replace(/[<>&'"]/g, (c) => {
    switch (c) {
      case '<':
        return '&lt;'
      case '>':
        return '&gt;'
      case '&':
        return '&amp;'
      case "'":
        return '&apos;'
      case '"':
        return '&quot;'
      default:
        return c
    }
  })
}
