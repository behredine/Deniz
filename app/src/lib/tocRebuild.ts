// Rebuilds a document's table of contents from the original file.
//
// Structure parsed at import time can be stale or wrong: an older build could
// write guessed section titles, and a PDF that had no bookmarks yields nothing.
// The imported file blob is kept, so the document can always be re-parsed and
// its real chapters and subtopics restored.

import { exec, genId, queryAll, timestamp } from './db'
import { ingestDocument } from './parsers'
import { getStoredFileBuffer } from './readerFile'
import { setTocSource } from './ai/smartToc'
import type { ParsedSection } from './parsers'
import type { Document } from '../types'

export interface RebuildResult {
  sections: number
  chapters: number
  source: string
}

/**
 * Re-parses the stored file and replaces document_sections with whatever the
 * parsers actually find. AI explanations are dropped because they were written
 * against the old section ids; the entries themselves come from the book.
 */
export async function rebuildContentsFromFile(documentId: string): Promise<RebuildResult> {
  // queryAll, not exec: exec returns a write result, not rows.
  const docs = await queryAll<Document>('SELECT * FROM documents WHERE id = ?1', [documentId])
  const doc = docs[0]
  if (!doc) throw new Error('Document not found.')

  const buffer = await getStoredFileBuffer(doc)
  if (!buffer) {
    throw new Error(
      'The original file for this document is no longer available. Re-import it to rebuild its contents.',
    )
  }

  const extension = doc.format === 'pdf' ? 'pdf' : doc.format
  const file = new File([buffer], `${doc.title}.${extension}`)
  const parsed = await ingestDocument(file, doc.title)

  const inserted = await replaceSections(documentId, parsed.sections)
  await setTocSource(documentId, inserted > 0 ? 'book' : 'none')

  // Explanations referenced the previous section ids.
  await exec('DELETE FROM concepts WHERE document_id = ?1', [documentId])
  await exec('UPDATE documents SET pages = ?1, word_count = ?2, updated_at = ?3 WHERE id = ?4', [
    parsed.pages.length,
    parsed.word_count,
    timestamp(),
    documentId,
  ])

  return {
    sections: inserted,
    chapters: parsed.sections.filter((section) => section.level <= 1).length,
    source: parsed.sections.length ? 'the book' : 'nothing detected',
  }
}

/**
 * Replaces all sections for a document. Parsers report parent_id as the
 * parent's title, which is resolved to the generated id here so the stored tree
 * matches Outline's id branch.
 */
export async function replaceSections(documentId: string, sections: ParsedSection[]): Promise<number> {
  await exec('DELETE FROM document_sections WHERE document_id = ?1', [documentId])

  const idByTitle = new Map<string, string>()
  const usedKeys = new Set<string>()
  let order = 0
  let inserted = 0

  for (const section of sections) {
    const parentId = section.parent_id ? (idByTitle.get(section.parent_id) ?? null) : null
    // Sibling titles may legitimately repeat across chapters, so de-duplicate
    // within a parent rather than globally.
    const key = `${parentId ?? 'root'}::${section.title.trim().toLowerCase()}`
    if (usedKeys.has(key)) continue
    usedKeys.add(key)

    const id = genId()
    await exec(
      `INSERT INTO document_sections (id, document_id, parent_id, title, level, start_page, end_page, start_offset, end_offset, depth, order_index, word_count)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [
        id,
        documentId,
        parentId,
        section.title,
        section.level,
        section.start_page ?? null,
        section.end_page ?? null,
        section.start_offset,
        section.end_offset,
        section.depth,
        order++,
        section.word_count,
      ],
    )
    if (!idByTitle.has(section.title)) idByTitle.set(section.title, id)
    inserted++
  }

  return inserted
}