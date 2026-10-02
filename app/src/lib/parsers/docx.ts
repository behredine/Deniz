// DOCX parser using mammoth (docx -> html -> text).
//
// mammoth preserves Word's Heading 1-9 styles as <h1>..<h6>, so the document's
// real outline is available without reading styles.xml directly. Pages and
// sections are derived from one shared character walk so a heading's page
// number always matches the text it introduces.

import * as mammoth from 'mammoth'
import type { ParsedDocument, ParsedPage, ParsedSection } from './common'
import { countWords, stripHtmlToText } from './common'

interface DocxBlock {
  type: 'heading' | 'text'
  level?: number
  value: string
}

export async function parseDocx(file: File | ArrayBuffer): Promise<ParsedDocument> {
  const arrayBuffer = file instanceof File ? await file.arrayBuffer() : file
  // mammoth ships two unzip implementations: the browser build accepts
  // { arrayBuffer }, the Node build only { buffer }. Supplying both lets the
  // same call work under either, without changing browser behaviour.
  const input = { arrayBuffer, buffer: new Uint8Array(arrayBuffer) }
  const result = await mammoth.convertToHtml(input)
  const fullText = stripHtmlToText(result.value)

  const meta = await mammoth.extractRawText(input)
  const lines = meta.value.split('\n').map((l) => l.trim()).filter(Boolean)

  const title = lines[0]?.slice(0, 200) || 'Untitled'
  const author = await extractAuthor(file)

  const blocks = readBlocks(result.value)
  const { pages, sections } = paginate(blocks, fullText)

  return {
    title,
    author,
    pages: pages.length ? pages : [{ page_number: 1, text: '' }],
    sections,
    chunks: [],
    word_count: countWords(fullText),
  }
}

/** Walks the mammoth HTML in document order, recording headings and text. */
function readBlocks(html: string): DocxBlock[] {
  const blocks: DocxBlock[] = []
  if (typeof document === 'undefined') return blocks
  // A detached element is used rather than DOMParser: mammoth returns a
  // fragment, and parsing a fragment is unreliable across HTML parsers.
  // Assigning innerHTML is both well-defined and the approach the rest of the
  // codebase already relies on.
  let root: HTMLElement
  try {
    const container = document.createElement('div')
    container.innerHTML = html
    root = container
  } catch {
    return blocks
  }

  const visit = (element: Element) => {
    for (const child of Array.from(element.children)) {
      const tag = child.tagName.toLowerCase()
      if (/^h[1-6]$/.test(tag)) {
        const value = normalise(child.textContent ?? '')
        if (value) blocks.push({ type: 'heading', level: Number(tag.slice(1)), value })
        continue
      }
      if (tag === 'p' || tag === 'li' || tag === 'blockquote' || tag === 'td' || tag === 'th') {
        // Nested lists render their own <li> children, so take the direct text.
        const value = normalise(Array.from(child.childNodes)
          .filter((node) => node.nodeType === 3)
          .map((node) => node.textContent ?? '')
          .join(' '))
        if (value) blocks.push({ type: 'text', value })
        continue
      }
      visit(child)
    }
  }
  visit(root)
  return blocks
}

function normalise(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * Flattens the blocks into one string, then cuts it into pseudo-pages of
 * ~1800 characters (the reader needs pages). Each heading resolves to the page
 * containing its offset. Offsets and page boundaries are both derived from the
 * same flattened string so they cannot drift apart.
 */
function paginate(blocks: DocxBlock[], fallbackText: string): { pages: ParsedPage[]; sections: ParsedSection[] } {
  const chunkSize = 1800

  const flat = blocks.map((block) => block.value).join('\n')
  const offsets: number[] = []
  let cursor = 0
  for (const block of blocks) {
    offsets.push(cursor)
    cursor += block.value.length + 1 // +1 for the join separator
  }

  const pages: ParsedPage[] = []
  for (let i = 0; i < flat.length; i += chunkSize) {
    pages.push({ page_number: pages.length + 1, text: flat.slice(i, i + chunkSize) })
  }
  if (!pages.length) {
    const chars = fallbackText.split('')
    for (let i = 0; i < chars.length; i += chunkSize) {
      pages.push({ page_number: pages.length + 1, text: chars.slice(i, i + chunkSize).join('') })
    }
  }

  const pageOf = (offset: number) => Math.min(pages.length, Math.floor(offset / chunkSize) + 1)

  const sections: ParsedSection[] = []
  blocks.forEach((block, index) => {
    if (block.type !== 'heading') return
    const startPage = pageOf(offsets[index])
    sections.push({
      title: block.value,
      level: Math.min(3, Math.max(1, block.level ?? 1)),
      depth: Math.max(0, Math.min(3, (block.level ?? 1) - 1)),
      start_page: startPage,
      end_page: undefined,
      parent_id: undefined,
      order_index: sections.length,
      start_offset: offsets[index],
      end_offset: offsets[index],
      word_count: 0,
    })
  })

  // A section runs until the next section at the same or shallower level. When
  // two headings share a page the section still ends on that page, so the range
  // is clamped to never start before its own first page.
  for (let i = 0; i < sections.length; i++) {
    const next = sections.slice(i + 1).find((s) => s.level <= sections[i].level)
    const start = sections[i].start_page ?? 1
    sections[i].end_page = next
      ? Math.max(start, (next.start_page ?? start) - 1)
      : Math.max(1, pages.length)
  }

  return { pages, sections }
}

async function extractAuthor(file: File | ArrayBuffer): Promise<string | undefined> {
  try {
    const arrayBuffer = file instanceof File ? await file.arrayBuffer() : file
    const zip = await (await import('jszip')).default.loadAsync(arrayBuffer)
    const coreProps = await zip.files['docProps/core.xml']?.async('text')
    if (coreProps) {
      const m = /<dc:creator>(.*?)<\/dc:creator>/i.exec(coreProps)
      if (m) return m[1].trim()
    }
  } catch {
    return undefined
  }
  return undefined
}