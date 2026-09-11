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

export function inferSections(
  pages: ParsedPage[],
): { sections: ParsedSection[]; pageToSection: Map<number, string> } {
  const sections: ParsedSection[] = []
  const pageToSection = new Map<number, string>()

  const headingRe = /^(chapter|part|section|unit|[0-9]+(\.[0-9]+)*)[\s\.\-–:]*\s*(.{2,120})$/i

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i]
    const text = clean(page.text)
    const lines = text.split('\n').map((l) => l.trim())
    // Heuristic: a heading near the top of a page or a short line matching
    // chapter/part/numbering pattern.
    for (let li = 0; li < Math.min(lines.length, 6); li++) {
      const line = lines[li]
      if (!line || line.length > 120) continue
      const m = line.match(headingRe)
      const singleShortTitle = line.length < 60 && countWords(line) < 8 && !line.endsWith('.')
      if (m || singleShortTitle) {
        const isChapter = /^(chapter|part|unit|[\d]+)\b/i.test(line)
        const title = m ? (m[2] || line) : line
        const level = isChapter ? 1 : line.startsWith(String.fromCharCode(48)) ? 2 : m && /[a-z]/.test(m[1]) ? 2 : 1
        const sec: ParsedSection = {
          title,
          level,
          depth: level,
          start_page: page.page_number,
          order_index: sections.length,
          start_offset: i,
          end_offset: i,
          word_count: 0,
        }
        pageToSection.set(page.page_number, title)
        sections.push(sec)
        break
      }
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
    if (stack.length) s.parent_id = stack[stack.length - 1].title
    else s.parent_id = undefined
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
