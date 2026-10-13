// Document import & discovery pipeline:
// 1. Instant local PDF discovery across the computer (zero parsing during scan).
// 2. Manual "Add document" support as fallback.
// 3. Lazy text extraction and RAG chunk indexing triggered when the user opens a book.

import { detectFormat, ingestFromBuffer } from './parsers'
import { exec, queryAll, queryOne, timestamp, genId, getDB, persist } from './db'
import { useLibrary } from '../stores/useLibrary'
import { storeFileBlob, getStoredFileBuffer } from './readerFile'
import type { Document } from '../types'
import { trackDocumentImported } from './telemetry'

export interface LocalPdfEntry {
  path: string
  title: string
  file_size: number
  modified_ms: number
  folder: string
}

const DISMISSED_KEY = 'deniz_dismissed_paths'
const indexingInFlight = new Map<string, Promise<Document>>()
let scanInFlight: Promise<number> | null = null

function getDismissedPaths(): Set<string> {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(DISMISSED_KEY) : null
    if (!raw) return new Set()
    const arr = JSON.parse(raw)
    return new Set(Array.isArray(arr) ? arr.map((p: string) => String(p).toLowerCase()) : [])
  } catch {
    return new Set()
  }
}

export function dismissDiscoveredPath(filePath?: string): void {
  if (!filePath || typeof localStorage === 'undefined') return
  try {
    const set = getDismissedPaths()
    set.add(filePath.replace(/\\/g, '/').toLowerCase())
    localStorage.setItem(DISMISSED_KEY, JSON.stringify(Array.from(set)))
  } catch {
    /* ignore */
  }
}

export function clearDismissedPaths(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(DISMISSED_KEY)
    }
  } catch {
    /* ignore */
  }
}

async function fetchComputerPdfs(): Promise<LocalPdfEntry[]> {
  try {
    const mod = await import('./platform')
    if ((await mod.detectPlatform()) === 'tauri') {
      const core = await import('@tauri-apps/api/core')
      const list = await core.invoke<LocalPdfEntry[]>('scan_local_pdfs')
      if (Array.isArray(list)) return list
    }
  } catch {
    /* fall through to dev server endpoint */
  }
  try {
    const res = await fetch('/__deniz_local_pdfs')
    if (res.ok) {
      const list = await res.json()
      if (Array.isArray(list)) return list
    }
  } catch {
    /* noop */
  }
  return []
}

/**
 * Instantly scans the computer for PDF documents and registers them in the Library
 * without performing heavy text extraction or outline building.
 */
export async function scanAndSyncLocalPdfs(options?: { resetDismissed?: boolean }): Promise<number> {
  if (options?.resetDismissed) {
    clearDismissedPaths()
  }
  if (scanInFlight) return scanInFlight

  scanInFlight = (async () => {
    try {
      const discovered = await fetchComputerPdfs()
      if (discovered.length === 0) return 0

      const dismissed = getDismissedPaths()
      const existing = await queryAll<{ id: string; title: string; file_path: string; file_size: number }>(
        'SELECT id, title, file_path, file_size FROM documents',
      )

      const byPath = new Map<string, { id: string; title: string; file_path: string; file_size: number }>()
      const byTitleSize = new Map<string, { id: string; title: string; file_path: string; file_size: number }>()

      for (const doc of existing) {
        if (doc.file_path) {
          byPath.set(doc.file_path.replace(/\\/g, '/').toLowerCase(), doc)
        }
        byTitleSize.set(`${doc.title.trim().toLowerCase()}::${doc.file_size}`, doc)
      }

      const db = await getDB()
      let added = 0
      let updated = 0

      db.run('BEGIN')
      try {
        for (const item of discovered) {
          const normPath = item.path.replace(/\\/g, '/')
          const pathKey = normPath.toLowerCase()
          if (dismissed.has(pathKey)) continue
          if (byPath.has(pathKey)) continue

          const cleanTitle = item.title.replace(/[_-]+/g, ' ').trim() || item.title || 'Untitled'
          const titleKey = `${cleanTitle.toLowerCase()}::${item.file_size}`
          const rawTitleKey = `${item.title.trim().toLowerCase()}::${item.file_size}`
          const matched = byTitleSize.get(titleKey) ?? byTitleSize.get(rawTitleKey)

          if (matched) {
            if (!matched.file_path) {
              db.run('UPDATE documents SET file_path = ?1, metadata_json = ?2 WHERE id = ?3', [
                normPath,
                JSON.stringify({ folder: item.folder, auto_discovered: true }),
                matched.id,
              ])
              byPath.set(pathKey, { ...matched, file_path: normPath })
              updated++
            }
            continue
          }

          const id = genId()
          const isoDate = item.modified_ms > 0 ? new Date(item.modified_ms).toISOString() : timestamp()
          const metaJson = JSON.stringify({ folder: item.folder, auto_discovered: true })

          db.run(
            `INSERT INTO documents (id, title, author, format, file_path, file_size, pages, word_count, status, created_at, updated_at, last_page, metadata_json)
             VALUES (?,?,?,?,?,?,0,0,'indexed',?,?,1,?)`,
            [id, cleanTitle, null, 'pdf', normPath, item.file_size, isoDate, isoDate, metaJson],
          )
          byPath.set(pathKey, { id, title: cleanTitle, file_path: normPath, file_size: item.file_size })
          added++
        }
        db.run('COMMIT')
      } catch (e) {
        db.run('ROLLBACK')
        throw e
      }

      if (added > 0 || updated > 0) {
        await persist(db)
      }
      return added
    } catch (e) {
      console.warn('Local PDF scan skipped:', e)
      return 0
    } finally {
      scanInFlight = null
    }
  })()

  return scanInFlight
}

/**
 * Lazily extracts text pages and RAG chunks when a user selects/opens a book from the Library.
 * If already extracted, returns immediately.
 */
export async function ensureDocumentIndexed(doc: Document): Promise<Document> {
  const existingCount = await queryOne<{ n: number }>(
    'SELECT COUNT(*) AS n FROM document_pages WHERE document_id = ?1',
    [doc.id],
  )
  if ((existingCount?.n ?? 0) > 0 && doc.pages > 0) {
    return doc
  }

  const active = indexingInFlight.get(doc.id)
  if (active) return active

  const promise = (async (): Promise<Document> => {
    try {
      const buffer = await getStoredFileBuffer(doc)
      if (!buffer) return doc

      const mime = doc.format === 'pdf' ? 'application/pdf' : doc.format === 'epub' ? 'application/epub+zip' : 'text/plain'
      const parsed = await ingestFromBuffer(buffer, `${doc.title}.${doc.format}`, mime, doc.title)

      const db = await getDB()
      const now = timestamp()

      db.run('BEGIN')
      try {
        db.run('DELETE FROM document_pages WHERE document_id = ?1', [doc.id])
        db.run('DELETE FROM document_chunks WHERE document_id = ?1', [doc.id])

        for (const p of parsed.pages) {
          const words = p.text ? p.text.trim().split(/\s+/).filter(Boolean).length : 0
          db.run(
            'INSERT INTO document_pages (id, document_id, page_number, text, char_count, word_count, section_id) VALUES (?,?,?,?,?,?,NULL)',
            [genId(), doc.id, p.page_number, p.text, p.text.length, words],
          )
        }

        for (const c of parsed.chunks) {
          db.run(
            'INSERT INTO document_chunks (id, document_id, page_number, chunk_index, text, char_count) VALUES (?,?,?,?,?,?)',
            [genId(), doc.id, c.page_number ?? null, c.chunk_index, c.text, c.text.length],
          )
        }

        const resolvedAuthor = doc.author || parsed.author || null
        db.run(
          'UPDATE documents SET pages = ?1, word_count = ?2, author = ?3, status = ?4, updated_at = ?5 WHERE id = ?6',
          [parsed.pages.length, parsed.word_count, resolvedAuthor, 'indexed', now, doc.id],
        )
        db.run('COMMIT')
      } catch (e) {
        db.run('ROLLBACK')
        throw e
      }

      await persist(db)

      const updatedDoc: Document = {
        ...doc,
        author: doc.author || parsed.author,
        pages: parsed.pages.length,
        word_count: parsed.word_count,
        status: 'indexed',
        updated_at: now,
      }
      useLibrary.getState().upsertDocument(updatedDoc)
      trackDocumentImported(doc.format, parsed.pages.length)
      return updatedDoc
    } catch (e) {
      console.error('Lazy indexing failed for', doc.title, e)
      return doc
    } finally {
      indexingInFlight.delete(doc.id)
    }
  })()

  indexingInFlight.set(doc.id, promise)
  return promise
}

export async function ensureDocumentIndexedById(docId: string): Promise<Document | null> {
  const doc = await queryOne<Document>('SELECT * FROM documents WHERE id = ?1', [docId])
  if (!doc) return null
  return ensureDocumentIndexed(doc)
}

/**
 * Manual "Add document" import: stores the file blob and registers the document
 * immediately without blocking on outline or full RAG extraction.
 */
export async function importFiles(files: FileList | File[]): Promise<void> {
  const library = useLibrary.getState()
  for (const file of Array.from(files)) {
    const id = genId()
    const fmt = detectFormat(file.name)
    library.updateTask(id, { name: file.name, stage: 'Adding to library…', progress: 0.25 })

    if (!fmt) {
      library.updateTask(id, {
        stage: 'Unsupported file format',
        progress: 0,
        error: "We couldn't open this file. It may be in an unsupported format.",
      })
      continue
    }

    try {
      await storeFileBlob(id, file)
      const now = timestamp()
      const cleanTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim() || file.name

      const doc: Document = {
        id,
        title: cleanTitle,
        author: undefined,
        format: fmt,
        file_path: '',
        file_size: file.size,
        pages: 0,
        word_count: 0,
        status: 'indexed',
        created_at: now,
        updated_at: now,
        last_page: 1,
        completion: 0,
        chapters_done: 0,
        metadata_json: JSON.stringify({ folder: 'Added manually', auto_discovered: false }),
      }

      await exec(
        `INSERT INTO documents (id, title, author, format, file_path, file_size, pages, word_count, status, created_at, updated_at, last_page, metadata_json)
         VALUES (?,?,?,?,?,?,0,0,'indexed',?,?,1,?)`,
        [doc.id, doc.title, null, doc.format, '', doc.file_size, now, now, doc.metadata_json],
      )
      library.upsertDocument(doc)
      library.updateTask(id, { stage: 'Ready', progress: 1 })
    } catch (e) {
      console.error('import failed for', file.name, e)
      library.updateTask(id, {
        stage: 'Could not import file',
        progress: 0,
        error: "We couldn't open this file. It may be damaged or in an unsupported format.",
      })
    }
  }
  await useLibrary.getState().refresh()
}

export async function importByPath(paths: string[]): Promise<void> {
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