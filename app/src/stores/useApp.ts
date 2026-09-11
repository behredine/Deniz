// Global app state: navigation, theme, settings, platform.

import { create } from 'zustand'
import type { AppSettings } from '../types'

export type Route =
  | { name: 'home' }
  | { name: 'library' }
  | { name: 'study'; documentId: string }
  | { name: 'map'; documentId: string }
  | { name: 'quizzes'; documentId?: string }
  | { name: 'progress' }
  | { name: 'notebooks' }
  | { name: 'audio' }
  | { name: 'settings' }

export type Platform = 'tauri' | 'browser'

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  ui_density: 'comfortable',
  reduced_motion: false,
  reader_font_size: 17,
  reader_font_family: 'system',
  reader_width: 60,
  reader_theme: 'paper',
  comprehension_check: '5min',
  comprehension_custom_minutes: 5,
  quiz_frequency: 'chapter',
  quiz_difficulty: 'auto',
  ai_provider: '',
  ai_model: 'auto',
  ai_default_strategy: 'balanced',
  audio_volume: 0.8,
  audio_autoplay: false,
  audio_shuffle: false,
  audio_repeat: 'all',
  keymap: {},
}

interface AppState {
  route: Route
  platform: Platform
  ready: boolean
  settings: AppSettings
  setRoute: (r: Route) => void
  setPlatform: (p: Platform) => void
  setReady: (b: boolean) => void
  setSettings: (s: Partial<AppSettings>) => Promise<void>
  loadSettings: () => Promise<void>
}

export const useApp = create<AppState>((set, get) => ({
  route: { name: 'home' },
  platform: 'browser',
  ready: false,
  settings: DEFAULT_SETTINGS,

  setRoute: (route) => set({ route }),
  setPlatform: (platform) => set({ platform }),
  setReady: (ready) => set({ ready }),

  setSettings: async (partial) => {
    const next = { ...get().settings, ...partial }
    set({ settings: next })
    try {
      const { exec, timestamp } = await import('../lib/db')
      await exec(
        'INSERT INTO settings (key, value, updated_at) VALUES (?1,?2,?3) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
        ['app_settings', JSON.stringify(next), timestamp()],
      )
    } catch {
      /* persist non-fatal */
    }
    applyTheme(next.theme, next.reduced_motion)
  },

  loadSettings: async () => {
    try {
      const { queryOne } = await import('../lib/db')
      const row = await queryOne<{ value: string }>('SELECT value FROM settings WHERE key = ?1', ['app_settings'])
      if (row) {
        const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(row.value) } as AppSettings
        set({ settings: parsed })
        applyTheme(parsed.theme, parsed.reduced_motion)
      }
    } catch {
      /* first run */
    }
  },
}))

export function applyTheme(theme: AppSettings['theme'], reduced: boolean): void {
  const root = document.documentElement
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  root.classList.toggle('dark', dark)
  root.classList.toggle('reduce-motion', reduced)
}