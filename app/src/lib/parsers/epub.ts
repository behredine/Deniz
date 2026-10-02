// EPUB parser — unzip the container, parse OPF spine + XHTML content.
//
// Structure comes from the book itself, in priority order:
//   1. EPUB 3 navigation document (nav.xhtml, <nav epub:type="toc">)
//   2. EPUB 2 NCX table of contents (toc.ncx)
//   3. Heading elements (h1-h6) found inside the spine documents
// Only when none of those exist does the pipeline fall back to the generic
// text heuristic in ./common.

import JSZip from 'jszip'
import type { ParsedDocument, ParsedPage, ParsedSection } from './common'
import { countWords, stripHtmlToText, cleanHeadingText } from './common'

interface SpineItem {
  id: string
  href: string
  linear: string
}

interface TocEntry {
  title: string
  /** Path relative to the EPUB root, fragment stripped. */
  href: string
  depth: number
}

export async function parseEpub(file: File | ArrayBuffer): Promise<ParsedDocument> {
  const data =
    file instanceof File ? await file.arrayBuffer() : (file as ArrayBuffer)
  const zip = await JSZip.loadAsync(data)

  // Locate OPF (package document).
  const containerXml = await zip.files['META-INF/container.xml']?.async('text')
  const opfPath = containerXml
    ? /full-path="([^"]+)"/.exec(containerXml)?.[1]
    : undefined

  const opfEntries = Object.keys(zip.files).filter((f) => f.match(/\.opf$/i))
  const opfFile = opfPath || opfEntries[0]
  if (!opfFile) return emptyResult()

  const opf = await zip.files[opfFile].async('text')
  const baseDir = opfFile.split('/').slice(0, -1).join('/')

  const titleMatch = /<dc:title[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf)
  const authorMatch = /<dc:creator[^>]*>([\s\S]*?)<\/dc:creator>/i.exec(opf)
  const title = (titleMatch?.[1] || '').replace(/<[^>]+>/g, '').trim() || 'Untitled'
  const author = (authorMatch?.[1] || '').replace(/<[^>]+>/g, '').trim()

  // Manifest: id -> href, plus the media type / properties we need to find the
  // navigation document.
  const manifest = new Map<string, { href: string; mediaType: string; properties: string }>()
  const itemRe = /<item\b[^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = itemRe.exec(opf))) {
    const id = /id="([^"]+)"/i.exec(m[0])?.[1]
    const href = /href="([^"]+)"/i.exec(m[0])?.[1]
    if (!id || !href) continue
    manifest.set(id, {
      href: joinPath(baseDir, href),
      mediaType: /media-type="([^"]+)"/i.exec(m[0])?.[1] ?? '',
      properties: /properties="([^"]+)"/i.exec(m[0])?.[1] ?? '',
    })
  }

  // Spine: ordered idrefs.
  const spine: SpineItem[] = []
  const spineRe = /<itemref\b[^>]*>/gi
  while ((m = spineRe.exec(opf))) {
    const idref = /idref="([^"]+)"/i.exec(m[0])?.[1]
    if (!idref) continue
    const entry = manifest.get(idref)
    if (entry) {
      spine.push({ id: idref, href: entry.href, linear: /linear="no"/i.test(m[0]) ? 'no' : 'yes' })
    }
  }

  // Build pages, keeping each spine document's headings so the TOC fallback and
  // the section list agree with what is actually on the page. The spine href is
  // retained so TOC entries can be resolved back to a page.
  const pages: ParsedPage[] = []
  const spineHrefByPage = new Map<number, string>()
  const headingsByPage = new Map<number, { level: number; title: string }[]>()
  let pageNum = 1
  for (const item of spine) {
    const entryFile = zip.file(item.href)
    if (!entryFile) continue
    const xhtml = await entryFile.async('text')
    const text = stripHtmlToText(xhtml)
    if (!text) continue
    pages.push({ page_number: pageNum, text })
    spineHrefByPage.set(pageNum, item.href)
    const headings = collectHeadings(xhtml)
    if (headings.length) headingsByPage.set(pageNum, headings)
    pageNum++
  }

  // Prefer the book's own declared table of contents.
  const toc = await readDeclaredToc(zip, manifest)
  const sections = toc.length
    ? sectionsFromToc(toc, pages, spineHrefByPage)
    : sectionsFromHeadings(headingsByPage, pages)

  return {
    title,
    author: author || undefined,
    pages,
    sections,
    chunks: [],
    word_count: pages.reduce((a, p) => a + countWords(p.text), 0),
    language: 'en',
  }
}

function emptyResult(): ParsedDocument {
  return { title: 'Untitled', pages: [], sections: [], chunks: [], word_count: 0 }
}

// ── Path helpers ──────────────────────────────────────────────
function joinPath(base: string, href: string): string {
  const clean = decodeURIComponent(href.split('#')[0].split('?')[0])
  if (!base) return clean.replace(/^\/+/, '')
  return `${base}/${clean}`.replace(/^\/+/, '').replace(/\/{2,}/g, '/')
}

function dirOf(path: string): string {
  const parts = path.split('/')
  parts.pop()
  return parts.join('/')
}

// ── Declared TOC (EPUB 3 nav document, then EPUB 2 NCX) ───────
async function readDeclaredToc(
  zip: JSZip,
  manifest: Map<string, { href: string; mediaType: string; properties: string }>,
): Promise<TocEntry[]> {
  const navEntry = [...manifest.values()].find((item) => /\bnav\b/.test(item.properties))
  const navCandidates = navEntry
    ? [navEntry.href]
    : Object.keys(zip.files).filter((name) => /nav\.xhtml$/i.test(name))

  for (const candidate of navCandidates) {
    const file = zip.file(candidate)
    if (!file) continue
    const entries = parseNavDocument(await file.async('text'), dirOf(candidate))
    if (entries.length) return entries
  }

  const ncxEntry = [...manifest.values()].find((item) => /dtbncx\+xml/i.test(item.mediaType))
  const ncxCandidates = ncxEntry
    ? [ncxEntry.href]
    : Object.keys(zip.files).filter((name) => /\.ncx$/i.test(name))

  for (const candidate of ncxCandidates) {
    const file = zip.file(candidate)
    if (!file) continue
    const entries = parseNcx(await file.async('text'), dirOf(candidate))
    if (entries.length) return entries
  }

  return []
}

/** EPUB 3: <nav epub:type="toc"><ol><li><a href>… */
function parseNavDocument(xhtml: string, baseDir: string): TocEntry[] {
  const doc = parseHtml(xhtml)
  if (!doc) return []
  const navs = Array.from(doc.getElementsByTagName('nav'))
  const tocNav =
    navs.find((nav) => /toc/i.test(nav.getAttribute('epub:type') ?? '')) ??
    navs.find((nav) => /doc-toc/i.test(nav.getAttribute('role') ?? '')) ??
    navs[0]
  if (!tocNav) return []

  const entries: TocEntry[] = []
  const walk = (list: Element | null, depth: number) => {
    if (!list) return
    for (const li of Array.from(list.children)) {
      if (li.tagName.toLowerCase() !== 'li') continue
      const anchor = li.getElementsByTagName('a')[0]
      if (anchor) {
        const label = cleanTocTitle(anchor.textContent ?? '')
        const href = anchor.getAttribute('href') ?? ''
        if (label) entries.push({ title: label, href: joinPath(baseDir, href), depth })
      }
      // A nested <ol> inside this <li> is the next level down.
      for (const child of Array.from(li.children)) {
        if (child.tagName.toLowerCase() === 'ol') walk(child, depth + 1)
      }
    }
  }
  walk(tocNav.getElementsByTagName('ol')[0] ?? null, 0)
  return entries
}

/**
 * EPUB 2: <navMap><navPoint><navLabel><text>…
 *
 * The tag scanner is tried first on purpose. An NCX is machine-generated and
 * regular, whereas both DOM parsers mishandle it: a strict XML parser is
 * case-sensitive on tag lookup, and the lenient HTML parser treats
 * `<content src=…/>` as an opening tag and absorbs the following nested
 * navPoint, flattening the tree. Scanning the tags cannot be fooled that way.
 */
function parseNcx(xml: string, baseDir: string): TocEntry[] {
  const scanned = parseNcxByScan(xml, baseDir)
  if (scanned.length) return scanned
  for (const doc of [parseStrictXml(xml), parseHtml(xml)]) {
    if (!doc) continue
    const entries = walkNcx(doc, baseDir)
    if (entries.length) return entries
  }
  return []
}

function walkNcx(doc: Document, baseDir: string): TocEntry[] {
  const entries: TocEntry[] = []
  const walk = (points: Element[], depth: number) => {
    for (const point of points) {
      if (point.tagName.toLowerCase() !== 'navpoint') continue
      const label = point.getElementsByTagName('navlabel')[0]
      const text = label?.getElementsByTagName('text')[0]?.textContent ?? ''
      const content = point.getElementsByTagName('content')[0]
      const title = cleanTocTitle(text)
      if (title) {
        entries.push({
          title,
          href: joinPath(baseDir, content?.getAttribute('src') ?? ''),
          depth,
        })
      }
      walk(
        Array.from(point.children).filter((child) => child.tagName.toLowerCase() === 'navpoint'),
        depth + 1,
      )
    }
  }

  const navMap = doc.getElementsByTagName('navmap')[0]
  const top = navMap
    ? Array.from(navMap.children).filter((child) => child.tagName.toLowerCase() === 'navpoint')
    : []
  walk(top, 0)
  return entries
}

/**
 * Last-resort NCX reader that does not depend on a DOM. Finds navPoint
 * boundaries by scanning tags and pairs them with a stack, so nesting is
 * recovered even when the XML parser rejects the file.
 */
function parseNcxByScan(xml: string, baseDir: string): TocEntry[] {
  // Closing tags are encountered innermost-first, so each entry keeps the
  // offset of its *opening* tag and the list is sorted by it to restore the
  // document (pre-order) sequence a table of contents expects.
  const collected: { at: number; depth: number; entry: TocEntry }[] = []
  const stack: number[] = []
  const eventRe = /<navPoint\b[^>]*>|<\/navPoint\s*>/gi
  let match: RegExpExecArray | null
  while ((match = eventRe.exec(xml))) {
    if (/^<\/navPoint/i.test(match[0])) {
      const start = stack.pop()
      if (start === undefined) continue
      const block = xml.slice(start, match.index + match[0].length)
      const label = /<navLabel>[\s\S]*?<text>([\s\S]*?)<\/text>/i.exec(block)?.[1] ?? ''
      const src = /<content\b[^>]*\bsrc="([^"]*)"/i.exec(block)?.[1] ?? ''
      const title = cleanTocTitle(decodeEntities(label))
      if (title) {
        collected.push({
          at: start,
          depth: stack.length,
          entry: { title, href: joinPath(baseDir, src), depth: stack.length },
        })
      }
    } else {
      stack.push(match.index)
    }
  }
  return collected.sort((a, b) => a.at - b.at).map((item) => item.entry)
}

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/&amp;/g, '&')
}

function parseStrictXml(source: string): Document | null {
  try {
    if (typeof DOMParser === 'undefined') return null
    const doc = new DOMParser().parseFromString(source, 'application/xml')
    if (doc.querySelector('parsererror')) return null
    return doc
  } catch {
    return null
  }
}

function parseHtml(source: string): Document | null {
  try {
    if (typeof DOMParser === 'undefined') return null
    const doc = new DOMParser().parseFromString(source, 'text/html')
    return doc.body ? doc : null
  } catch {
    return null
  }
}

/**
 * Turns "Introduction ......... 15" into "Introduction". Shared with the text
 * heuristic via cleanHeadingText so titles are normalised identically
 * regardless of which parser produced them.
 */
export function cleanTocTitle(raw: string): string {
  return cleanHeadingText(raw)
}

// ── Turning structure into sections ───────────────────────────
function sectionsFromToc(
  toc: TocEntry[],
  pages: ParsedPage[],
  spineHrefByPage: Map<number, string>,
): ParsedSection[] {
  // TOC hrefs and spine hrefs are both root-relative but may differ in case or
  // in redundant "./" segments, so compare on a normalised trailing path.
  const normalise = (value: string) => {
    const bare = value.split('#')[0].split('?')[0].replace(/^\.\//, '')
    return bare.toLowerCase()
  }
  const spineByHref = new Map<string, number>()
  for (const [pageNumber, href] of spineHrefByPage) {
    const key = normalise(href)
    if (!spineByHref.has(key)) spineByHref.set(key, pageNumber)
  }
  const pageFor = (href: string): number | undefined => spineByHref.get(normalise(href))

  const usable = toc.filter((entry) => entry.title && entry.href)
  if (!usable.length) return []

  // Keep only entries we can place, but retain nesting depth from the original
  // list so a subtopic of a skipped entry is not promoted to a chapter.
  const placed = usable
    .map((entry) => ({ ...entry, start_page: pageFor(entry.href) }))
    .filter((entry) => entry.start_page !== undefined)

  if (!placed.length) return []

  const sections: ParsedSection[] = []
  placed.forEach((entry, index) => {
    const parentTitle = [...placed.slice(0, index)].reverse().find((e) => e.depth < entry.depth)?.title
    sections.push({
      title: entry.title,
      level: entry.depth + 1,
      depth: entry.depth,
      start_page: entry.start_page,
      end_page: undefined,
      parent_id: parentTitle,
      order_index: sections.length,
      start_offset: entry.start_page ?? 0,
      end_offset: entry.start_page ?? 0,
      word_count: 0,
    })
  })

  // A section runs until the next section at the same or shallower level. When
  // two entries share a page (common in EPUB, where a spine item is a page) the
  // section still ends on that page.
  const lastPage = pages.at(-1)?.page_number ?? 1
  for (let i = 0; i < sections.length; i++) {
    const next = sections.slice(i + 1).find((s) => s.level <= sections[i].level)
    const start = sections[i].start_page ?? 1
    sections[i].end_page = next ? Math.max(start, (next.start_page ?? start) - 1) : lastPage
  }
  return sections
}

function sectionsFromHeadings(
  headingsByPage: Map<number, { level: number; title: string }[]>,
  pages: ParsedPage[],
): ParsedSection[] {
  const sections: ParsedSection[] = []
  for (const page of pages) {
    const headings = headingsByPage.get(page.page_number)
    if (!headings) continue
    for (const heading of headings) {
      const title = cleanTocTitle(heading.title)
      if (!title) continue
      sections.push({
        title,
        level: Math.min(3, Math.max(1, heading.level)),
        depth: Math.min(3, Math.max(0, heading.level - 1)),
        start_page: page.page_number,
        parent_id: undefined,
        order_index: sections.length,
        start_offset: page.page_number,
        end_offset: page.page_number,
        word_count: 0,
      })
    }
  }
  const lastPage = pages.at(-1)?.page_number ?? 1
  for (let i = 0; i < sections.length; i++) {
    const next = sections.slice(i + 1).find((s) => s.level <= sections[i].level)
    const start = sections[i].start_page ?? 1
    sections[i].end_page = next ? Math.max(start, (next.start_page ?? start) - 1) : lastPage
  }
  return sections
}

/** Headings from a spine document, in the order they appear. */
function collectHeadings(xhtml: string): { level: number; title: string }[] {
  const doc = parseHtml(xhtml)
  if (!doc?.body) return []
  const out: { level: number; title: string }[] = []
  const visit = (element: Element) => {
    for (const child of Array.from(element.children)) {
      const match = /^h([1-6])$/i.exec(child.tagName)
      if (match) {
        const title = cleanTocTitle(child.textContent ?? '')
        if (title) out.push({ level: Number(match[1]), title })
      }
      visit(child)
    }
  }
  visit(doc.body)
  return out
}