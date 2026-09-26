// Platform detection + Tauri invocation. The app runs in two modes:
// 1. Browser mode (npm run dev) — everything works via sql.js + browser APIs.
// 2. Tauri mode — can optionally use native Rust commands for heavy work.

export type Platform = 'tauri' | 'browser'

export async function detectPlatform(): Promise<Platform> {
  try {
    const mod = await import('@tauri-apps/api/core')
    if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
      const { invoke } = mod
      const res = await invoke<string>('ping')
      if (res === 'pong') return 'tauri'
    }
  } catch {
    // fall through
  }
  return 'browser'
}

export async function tauriInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const mod = await import('@tauri-apps/api/core')
  return mod.invoke<T>(cmd, args)
}

export async function pickFiles(): Promise<string[] | null> {
  const isTauri = await detectPlatform()
  if (isTauri) {
    const dialog = await import('@tauri-apps/plugin-dialog')
    const fs = await import('@tauri-apps/plugin-fs')
    const sel = await dialog.open({ multiple: true, directory: false })
    if (!sel) return null
    const paths = Array.isArray(sel) ? sel : [sel]
    // Copy into app library via fs plugin; return temp paths for reading.
    const out: string[] = []
    for (const p of paths) {
      const bytes = await fs.readFile(p)
      const blob = new Blob([bytes])
      const url = URL.createObjectURL(blob)
      out.push(url)
    }
    return out
  }
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    input.accept = '.pdf,.epub,.docx,.pptx,.txt,application/pdf,application/epub+zip'
    input.onchange = () => {
      const files = input.files
      if (!files || files.length === 0) resolve(null)
      else resolve(Array.from(files).map((f) => f.name))
    }
    input.click()
  })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m`
  return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const m = Math.floor(s / 60)
  const sec = s % 60
  return `${m}:${sec.toString().padStart(2, '0')}`
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

export async function setWindowFullscreen(fullscreen: boolean): Promise<void> {
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window')
      await getCurrentWindow().setFullscreen(fullscreen)
      return
    } catch {
      // Fall through to browser Fullscreen API
    }
  }

  if (typeof document !== 'undefined') {
    try {
      if (fullscreen) {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen?.()
        }
      } else {
        if (document.fullscreenElement) {
          await document.exitFullscreen?.()
        }
      }
    } catch {
      // User gesture or permission limits handled gracefully
    }
  }
}

export function isWindowFullscreen(): boolean {
  if (typeof document !== 'undefined' && !!document.fullscreenElement) {
    return true
  }
  return false
}