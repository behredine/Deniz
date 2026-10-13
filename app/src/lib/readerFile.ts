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

async function readNativePathBytes(filePath: string): Promise<ArrayBuffer | null> {
  const mod = await import('./platform')
  if ((await mod.detectPlatform()) === 'tauri') {
    try {
      const core = await import('@tauri-apps/api/core')
      const raw = await core.invoke<number[] | Uint8Array>('read_local_file_bytes', { path: filePath })
      if (raw) {
        const view = raw instanceof Uint8Array ? raw : new Uint8Array(raw)
        return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
      }
    } catch {
      /* fallback to plugin-fs */
    }
    try {
      const fs = await import('@tauri-apps/plugin-fs')
      const bytes = await fs.readFile(filePath)
      if (bytes) {
        const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes as ArrayBufferLike)
        return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength) as ArrayBuffer
      }
    } catch {
      /* noop */
    }
  } else {
    try {
      const res = await fetch(`/__deniz_local_file?path=${encodeURIComponent(filePath)}`)
      if (res.ok) {
        return await res.arrayBuffer()
      }
    } catch {
      /* noop */
    }
  }
  return null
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
  if (doc.file_path && (doc.file_path.startsWith('blob:') || (doc.file_path.startsWith('http') && doc.format === 'pdf'))) {
    return doc.file_path
  }
  if (doc.file_path) {
    const buf = await readNativePathBytes(doc.file_path)
    if (buf) {
      const blob = new Blob([buf], { type: mimeFor(doc.format) })
      return URL.createObjectURL(blob)
    }
  }
  return null
}

export async function getStoredFileBuffer(doc: Document): Promise<ArrayBuffer | null> {
  // Raw bytes of the imported file, used to parse a document's pages and chunks.
  try {
    const buf = (await blobStore.getItem<ArrayBuffer>(`blob:${doc.id}`)) as ArrayBuffer | null
    if (buf) return buf
  } catch {
    /* fall through */
  }
  if (doc.file_path && !doc.file_path.startsWith('blob:') && !doc.file_path.startsWith('http')) {
    return await readNativePathBytes(doc.file_path)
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