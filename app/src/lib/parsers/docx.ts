// DOCX parser using mammoth (docx -> html -> text).

import * as mammoth from 'mammoth'
import type { ParsedDocument, ParsedPage } from './common'
import { countWords, stripHtmlToText } from './common'

export async function parseDocx(file: File | ArrayBuffer): Promise<ParsedDocument> {
  const arrayBuffer = file instanceof File ? await file.arrayBuffer() : file
  const result = await mammoth.convertToHtml({ arrayBuffer })
  const fullText = stripHtmlToText(result.value)

  const meta = await mammoth.extractRawText({ arrayBuffer })
  const lines = meta.value.split('\n').map((l) => l.trim()).filter(Boolean)

  const title = lines[0]?.slice(0, 200) || 'Untitled'
  const author = await extractAuthor(file)

  // Split DOCX into pseudo-pages (~1800 chars) so the reader can paginate.
  const pages: ParsedPage[] = []
  const chunkSize = 1800
  const chars = fullText.split('')
  for (let i = 0; i < chars.length; i += chunkSize) {
    pages.push({ page_number: pages.length + 1, text: chars.slice(i, i + chunkSize).join('') })
  }
  if (pages.length === 0) pages.push({ page_number: 1, text: '' })

  return {
    title,
    author,
    pages,
    sections: [],
    chunks: [],
    word_count: countWords(fullText),
  }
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