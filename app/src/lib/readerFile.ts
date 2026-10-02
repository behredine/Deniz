// Stores imported file blobs so the reader can render PDFs offline.
// In Tauri mode the native file path is used; in browser mode we persist
// the ArrayBuffer in IndexedDB.

import type { Document } from '../types'
import localforage from 'localforage'

const blobStore = localforage.createInstance({ name: 'deniz', storeName: 'blobs' })

export async function storeFileBlob(docId: string, blob: Blob | ArrayBuffer): Promise<void> {
  const data = blob instanceof Blob ? await blob.arrayBuffer() : blob
  await blobStore.setItem(`blob:${docId}`, data)
}

export async function getDocumentFile(doc: Document): Promise<string | null> {
  // PDF rendering needs a URL. First try stored blob, then file path.
  try {
    const buf = (await blobStore.getItem<ArrayBuffer>(`blob:${doc.id}`)) as ArrayBuffer | null
    if (buf) {
      const blob = new Blob([buf], { type: mimeFor(doc.format) })
      return URL.createObjectURL(blob)
    }
  } catch {
    /* fall to path */
  }
  if (doc.file_path && doc.file_path.startsWith('blob:') || (doc.file_path.startsWith('http') && doc.format === 'pdf')) {
    return doc.file_path
  }
  if (doc.file_path) {
    try {
      const mod = await import('./platform')
      if ((await mod.detectPlatform()) === 'tauri') {
        const fs = await import('@tauri-apps/plugin-fs')
        const bytes = await fs.readFile(doc.file_path)
        const blob = new Blob([bytes], { type: mimeFor(doc.format) })
        return URL.createObjectURL(blob)
      }
    } catch {
      /* noop */
    }
  }
  return null
}

export async function getStoredFileBuffer(doc: Document): Promise<ArrayBuffer | null> {
  // Raw bytes of the imported file, used to re-parse a document's structure.
  try {
    const buf = (await blobStore.getItem<ArrayBuffer>(`blob:${doc.id}`)) as ArrayBuffer | null
    if (buf) return buf
  } catch {
    /* fall through */
  }
  if (doc.file_path && !doc.file_path.startsWith('blob:') && !doc.file_path.startsWith('http')) {
    try {
      const mod = await import('./platform')
      if ((await mod.detectPlatform()) === 'tauri') {
        const fs = await import('@tauri-apps/plugin-fs')
        const bytes = await fs.readFile(doc.file_path)
        if (bytes) {
          // fs.readFile may hand back a view over a larger buffer, so copy the
          // exact range into a standalone ArrayBuffer.
          const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as ArrayBufferLike)
          return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
        }
      }
    } catch {
      /* noop */
    }
  }
  return null
}

function mimeFor(format: string): string {
  switch (format) {
    case 'pdf':
      return 'application/pdf'
    case 'epub':
      return 'application/epub+zip'
    default:
      return 'text/plain'
  }
}

export async function storeImportedFiles(docId: string, files: File[]): Promise<void> {
  for (const f of files) {
    await storeFileBlob(docId, f)
  }
}