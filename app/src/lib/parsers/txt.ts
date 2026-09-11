// TXT parser — paginate plain text.

import type { ParsedDocument, ParsedPage } from './common'
import { clean, countWords } from './common'

export async function parseTxt(file: File | ArrayBuffer, name = 'Untitled'): Promise<ParsedDocument> {
  const text =
    file instanceof File
      ? await file.text()
      : new TextDecoder().decode(file as ArrayBuffer)
  const cleanText = clean(text)

  const lines = cleanText.split('\n')
  const title = lines[0]?.slice(0, 120).trim() || name

  const pages: ParsedPage[] = []
  const chunkSize = 2200
  for (let i = 0; i < cleanText.length; i += chunkSize) {
    pages.push({ page_number: pages.length + 1, text: cleanText.slice(i, i + chunkSize) })
  }
  if (pages.length === 0) pages.push({ page_number: 1, text: '' })

  return {
    title,
    pages,
    sections: [],
    chunks: [],
    word_count: countWords(cleanText),
  }
}