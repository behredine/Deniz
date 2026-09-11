// EPUB parser — unzip the container, parse OPF spine + XHTML content.
// Uses epubjs when available for robustness; falls back to raw zip/XML.

import JSZip from 'jszip'
import type { ParsedDocument, ParsedPage } from './common'
import { countWords, stripHtmlToText } from './common'

interface SpineItem {
  id: string
  href: string
  linear: string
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

  // Manifest: id -> href
  const manifest = new Map<string, string>()
  const itemRe = /<item\b[^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = itemRe.exec(opf))) {
    const id = /id="([^"]+)"/i.exec(m[0])?.[1]
    const href = /href="([^"]+)"/i.exec(m[0])?.[1]
    if (id && href) manifest.set(id, href)
  }

  // Spine: ordered idrefs.
  const spine: SpineItem[] = []
  const spineRe = /<itemref\b[^>]*>/gi
  while ((m = spineRe.exec(opf))) {
    const idref = /idref="([^"]+)"/i.exec(m[0])?.[1]
    if (!idref) continue
    const href = manifest.get(idref)
    if (href) {
      spine.push({
        id: idref,
        href: `${baseDir ? baseDir + '/' : ''}${href}`.replace(/^\/+/, ''),
        linear: /linear="no"/i.test(m[0]) ? 'no' : 'yes',
      })
    }
  }

  const pages: ParsedPage[] = []
  let pageNum = 1
  for (const item of spine) {
    const file = zip.file(item.href)
    if (!file) continue
    const xhtml = await file.async('text')
    const text = stripHtmlToText(xhtml)
    if (!text) continue
    // Render inline images as placeholders? V1: keep text only.
    pages.push({ page_number: pageNum++, text })
  }

  return {
    title,
    author: author || undefined,
    pages,
    sections: [],
    chunks: [],
    word_count: pages.reduce((a, p) => a + countWords(p.text), 0),
    language: 'en',
  }
}

function emptyResult(): ParsedDocument {
  return { title: 'Untitled', pages: [], sections: [], chunks: [], word_count: 0 }
}