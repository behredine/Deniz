// Inserts a document's table of contents from the parsed file.
//
// Sections are written once, at import, from whatever the parsers find in the
// file itself: a PDF's bookmarks, an EPUB's nav document, or DOCX heading
// styles. Nothing here calls the AI, so a large book costs no extra time.

import { exec, genId } from './db'
import type { ParsedSection } from './parsers'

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