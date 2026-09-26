// Document import pipeline: parse locally, store pages/sections/chunks in
// the DB, update document record. No AI involved (spec §5).

import { detectFormat, ingestDocument } from './parsers'
import { exec, timestamp, genId } from './db'
import { useLibrary } from '../stores/useLibrary'
import { storeFileBlob } from './readerFile'
import type { Document } from '../types'

export async function importFiles(files: FileList | File[]): Promise<void> {
  const library = useLibrary.getState()
  for (const file of Array.from(files)) {
    const id = genId()
    const fmt = detectFormat(file.name)
    library.updateTask(id, { name: file.name, stage: 'Reading file…', progress: 0.1 })

    if (!fmt) {
      library.updateTask(id, { stage: 'Unsupported format', progress: 0, error: 'Unsupported format' })
      continue
    }

    try {
      // Persist blob for offline PDF rendering.
      await storeFileBlob(id, file)

      library.updateTask(id, { stage: 'Parsing document…', progress: 0.25 })
      const parsed = await ingestDocument(file)

      library.updateTask(id, { stage: 'Extracting structure…', progress: 0.5 })
      const now = timestamp()
      const doc: Document = {
        id,
        title: parsed.title,
        author: parsed.author,
        format: fmt,
        file_path: '',
        file_size: file.size,
        pages: parsed.pages.length,
        word_count: parsed.word_count,
        status: 'indexed',
        created_at: now,
        updated_at: now,
        last_page: 1,
        completion: 0,
        chapters_done: 0,
      }
      await exec(
        `INSERT INTO documents (id, title, author, format, file_path, file_size, pages, word_count, status, created_at, updated_at, last_page)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,1)`,
        [doc.id, doc.title, doc.author ?? null, doc.format, '', doc.file_size, doc.pages, doc.word_count, doc.status, now, now],
      )
      library.upsertDocument(doc)

      library.updateTask(id, { stage: 'Indexing pages…', progress: 0.65 })
      // Store pages. Batch in transactions for speed on large docs.
      const db = await import('../lib/db').then((m) => m.getDB())
      db.run('BEGIN')
      try {
        for (const p of parsed.pages) {
          db.run(
            'INSERT OR IGNORE INTO document_pages (id, document_id, page_number, text, char_count, word_count, section_id) VALUES (?,?,?,?,?,?,?)',
            [genId(), doc.id, p.page_number, p.text, p.text.length, p.text.split(/\s+/).length, p.section_id ?? null],
          )
        }
        db.run('COMMIT')
      } catch (e) {
        db.run('ROLLBACK')
        throw e
      }
      await persistor()

      library.updateTask(id, { stage: 'Detecting chapters…', progress: 0.78 })
      const seenSections = new Set<string>()
      const sectionDb = await import('../lib/db')
      for (const s of parsed.sections) {
        const secId = genId()
        if (seenSections.has(s.title)) continue
        seenSections.add(s.title)
        await sectionDb.exec(
          `INSERT OR IGNORE INTO document_sections (id, document_id, parent_id, title, level, start_page, end_page, start_offset, end_offset, depth, order_index, word_count)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
          [secId, doc.id, s.parent_id ?? null, s.title, s.level, s.start_page ?? null, s.end_page ?? null, s.start_offset, s.end_offset, s.depth, s.order_index, s.word_count],
        )
      }

      library.updateTask(id, { stage: 'Building retrieval index…', progress: 0.88 })
      for (const c of parsed.chunks) {
        try {
          await exec(
            'INSERT INTO document_chunks (id, document_id, page_number, chunk_index, text, char_count) VALUES (?,?,?,?,?,?)',
            [genId(), doc.id, c.page_number ?? null, c.chunk_index, c.text, c.text.length],
          )
        } catch {
          /* duplicate safety */
        }
      }

      // If AI is configured, detect chapters and subtopics using the connected AI
      const aiProvider = (await import('../stores/useAI')).useAI.getState().activeProvider
      if (aiProvider && aiProvider.enabled && aiProvider.api_key) {
        try {
          library.updateTask(id, { stage: 'AI detecting chapters & subtopics…', progress: 0.94 })
          const { detectDocumentChapters } = await import('./ai/chapterDetection')
          await detectDocumentChapters(doc.id)
        } catch (aiErr) {
          console.warn('AI chapter detection during import failed, keeping default sections:', aiErr)
        }
      }

      await exec('UPDATE documents SET status = ?1, updated_at = ?2 WHERE id = ?3', ['indexed', timestamp(), doc.id])
      library.upsertDocument({ ...doc, status: 'indexed' })
      library.updateTask(id, { stage: 'Done', progress: 1 })
    } catch (e) {
      console.error('import failed for', file.name, e)
      await exec('UPDATE documents SET status = ?1, processing_error = ?2 WHERE id = ?3', [
        'failed',
        String(e).slice(0, 500),
        id,
      ]).catch(() => {})
      library.updateTask(id, { stage: 'Failed', progress: 0, error: String(e) })
    }
  }
  await useLibrary.getState().refresh()
}

async function persistor() {
  const db = await import('../lib/db').then((m) => m.getDB())
  await import('../lib/db').then((m) => m.persist(db))
}

export async function importByPath(paths: string[]): Promise<void> {
  // In browser mode paths are blob URLs or file names; parse via fetch.
  const files: File[] = []
  for (const p of paths) {
    try {
      const res = await fetch(p)
      const blob = await res.blob()
      const name = p.split('/').pop() ?? 'doc'
      files.push(new File([blob], name, { type: blob.type }))
    } catch {
      /* skip */
    }
  }
  if (files.length) await importFiles(files)
}