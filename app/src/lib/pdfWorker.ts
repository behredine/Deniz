// Centralized PDF.js worker initializer.
// Serves the worker from the public asset directory so it resolves cleanly
// across both Vite dev server (web browser) and Tauri desktop webview.

import * as pdfjsLib from 'pdfjs-dist'

let initialized = false

export function ensurePdfWorker(): void {
  if (initialized && pdfjsLib.GlobalWorkerOptions.workerSrc) return

  if (typeof window !== 'undefined') {
    pdfjsLib.GlobalWorkerOptions.workerSrc = `${window.location.origin}/pdf.worker.min.mjs`
  } else {
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'
  }
  initialized = true
}
