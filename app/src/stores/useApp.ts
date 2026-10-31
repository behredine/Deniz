// Global app state: navigation, theme, settings, platform.

import { create } from 'zustand'
import type { AppSettings } from '../types'

export type Route =
  | { name: 'home' }
  | { name: 'library' }
  | { name: 'study'; documentId: string }
  | { name: 'quizzes'; documentId?: string }
  | { name: 'progress' }
  | { name: 'notebooks'; documentId?: string }
  | { name: 'projects'; documentId?: string }
  | { name: 'audio' }
  | { name: 'settings' }
  | { name: 'onboarding' }

export type Platform = 'tauri' | 'browser'

const ROUTE_LABELS: Record<Route['name'], string> = {
  home: 'Home',
  library: 'Library',
  study: 'Reader',
  quizzes: 'Quizzes',
  progress: 'Progress',
  notebooks: 'Notebooks',
  projects: 'Projects',
  audio: 'Audio',
  settings: 'Settings',
  onboarding: 'Welcome',
}

// Upper bound on the back stack so long reading sessions cannot grow it
// without limit. Dropping the oldest entries is invisible in practice.
const HISTORY_LIMIT = 60

function sameRoute(a: Route, b: Route): boolean {
  if (a.name !== b.name) return false
  return routeDocumentId(a) === routeDocumentId(b)
}

function routeDocumentId(route: Route): string | undefined {
  return 'documentId' in route ? route.documentId : undefined
}

// Human label for a route, preferring the open document's title for the
// document-scoped routes so "Back to X" names the book rather than the view.
// The open document is passed in whole so the title is only used when it
// belongs to the document we are actually returning to.
export function routeLabel(route: Route, openDocument?: { id: string; title: string } | null): string {
  const docId = routeDocumentId(route)
  if (docId && openDocument && openDocument.id === docId) return openDocument.title
  return ROUTE_LABELS[route.name]
}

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
  telemetry_enabled: true,
  engineer_mode: false,
  engineer_default_stack: 'typescript',
  engineer_level: 'intermediate',
}

interface AppState {
  route: Route
  history: Route[]
  platform: Platform
  ready: boolean
  settings: AppSettings
  setRoute: (r: Route) => void
  goBack: () => void
  canGoBack: () => boolean
  setPlatform: (p: Platform) => void
  setReady: (b: boolean) => void
  setSettings: (s: Partial<AppSettings>) => Promise<void>
  loadSettings: () => Promise<void>
}

export const useApp = create<AppState>((set, get) => ({
  route: { name: 'home' },
  history: [],
  platform: 'browser',
  ready: false,
  settings: DEFAULT_SETTINGS,

  // Browser-style back stack: visiting a new route pushes the route we are
  // leaving onto `history`. Re-selecting the current route is a no-op so the
  // back arrow never dead-ends on a duplicate of the page you are on.
  setRoute: (route) =>
    set((s) => {
      if (sameRoute(s.route, route)) return s
      return { route, history: [...s.history, s.route].slice(-HISTORY_LIMIT) }
    }),

  goBack: () =>
    set((s) => {
      if (!s.history.length) return s
      const previous = s.history[s.history.length - 1]
      return { route: previous, history: s.history.slice(0, -1) }
    }),

  canGoBack: () => get().history.length > 0,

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

// The route the back arrow would return to, or null when there is no history.
// Selected as a primitive-free array reference so the button only re-renders
// when the stack actually changes.
export function usePreviousRoute(): Route | null {
  return useApp((s) => (s.history.length ? s.history[s.history.length - 1] : null))
}

export function applyTheme(theme: AppSettings['theme'], reduced: boolean): void {
  const root = document.documentElement
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const dark = theme === 'dark' || (theme === 'system' && systemDark)
  root.classList.toggle('dark', dark)
  root.classList.toggle('reduce-motion', reduced)
}