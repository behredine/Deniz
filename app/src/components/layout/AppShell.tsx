// App shell: translucent collapsible navigation sidebar with brand green active pills,
// main content area, audio mini-player, command palette, and about modal.

import type { Route } from '../../stores/useApp'
import { useApp } from '../../stores/useApp'
import { useAudio } from '../../stores/useAudio'
import { useReader } from '../../stores/useReader'
import { clsx } from 'clsx'
import {
  BookOpen,
  Home,
  Info,
  Library,
  ListChecks,
  Mic2,
  Moon,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Terminal,
  TrendingUp,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { AudioMiniPlayer } from '../audio/AudioMiniPlayer'
import { BackButton } from './BackButton'
import { CommandPalette } from './CommandPalette'
import { AboutModal } from './AboutModal'

const MAIN_NAV: { route: Route['name']; label: string; icon: typeof Home }[] = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'library', label: 'Library', icon: Library },
  { route: 'study', label: 'Study Reader', icon: BookOpen },
  { route: 'quizzes', label: 'Quizzes', icon: ListChecks },
  { route: 'progress', label: 'Progress', icon: TrendingUp },
  { route: 'notebooks', label: 'Notebooks', icon: NotebookPen },
  { route: 'projects', label: 'Projects', icon: Terminal },
  { route: 'audio', label: 'Audio', icon: Mic2 },
  { route: 'settings', label: 'Settings', icon: Settings },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { route, setRoute, settings, setSettings } = useApp()
  const distractionFree = useReader((s) => s.distractionFree)
  const hasTracks = useAudio((s) => s.tracks.length > 0)
  const [collapsed, setCollapsed] = useState(false)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)

  const currentName = route.name

  // Study route requires a doc; clicking it when no doc is open goes to library.
  const handleNav = (name: Route['name']) => {
    if (name === 'study') {
      const doc = useReader.getState().document
      if (doc) setRoute({ name: 'study', documentId: doc.id })
      else setRoute({ name: 'library' })
      return
    }
    setRoute({ name } as Route)
  }

  // Global Ctrl/Cmd+K listener for Command Palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandPaletteOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleToggleTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark'
    void setSettings({ theme: next })
  }

  if (distractionFree) return <>{children}</>

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 font-sans">
      {/* ── Main Workspace Body (Sidebar + Content) ────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Left Navigation Rail */}
        <aside
          className={clsx(
            'flex shrink-0 flex-col border-r border-slate-200/80 bg-white/80 backdrop-blur-md transition-all duration-200 dark:border-slate-800/80 dark:bg-slate-900/80 z-10',
            collapsed ? 'w-[56px]' : 'w-56',
          )}
        >
          {/* Rail Header / Collapse Trigger */}
          <div className="flex h-11 shrink-0 items-center justify-between px-3 border-b border-slate-100 dark:border-slate-800/60">
            {collapsed ? (
              <button
                onClick={() => setCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="flex h-8 w-full items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
              >
                <PanelLeftOpen size={16} />
              </button>
            ) : (
              <>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                  Workspace
                </span>
                <button
                  onClick={() => setCollapsed(true)}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  <PanelLeftClose size={15} />
                </button>
              </>
            )}
          </div>

          {/* Primary Navigation Links */}
          <nav id="app-sidebar-nav" className="flex-1 space-y-1 px-2 py-3 overflow-y-auto">
            {MAIN_NAV.map((item) => {
              const Icon = item.icon
              const isStudyish =
                (currentName === 'study' && item.route === 'study') ||
                currentName === item.route

              return (
                <button
                  key={item.route}
                  onClick={() => handleNav(item.route)}
                  title={item.label}
                  className={clsx(
                    'flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-xs font-medium transition-all duration-150',
                    isStudyish
                      ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-semibold border-l-2 border-emerald-500 shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100',
                  )}
                >
                  <Icon
                    size={16}
                    className={clsx(
                      'shrink-0',
                      isStudyish ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400',
                    )}
                  />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </button>
              )
            })}
          </nav>

          {/* Sidebar Footer */}
          <div className="border-t border-slate-100 p-2 dark:border-slate-800/60">
            {!collapsed ? (
              <div className="flex items-center justify-between gap-1">
                <button
                  onClick={() => setAboutOpen(true)}
                  className="flex flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-500 hover:bg-slate-100/80 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-200 transition-colors"
                >
                  <Info size={14} className="text-slate-400 shrink-0" />
                  <span className="truncate">About Deniz</span>
                </button>
                <button
                  onClick={handleToggleTheme}
                  title={settings.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  {settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-1">
                <button
                  onClick={handleToggleTheme}
                  title={settings.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  {settings.theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                </button>
                <button
                  onClick={() => setAboutOpen(true)}
                  title="About Deniz"
                  className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  <Info size={14} className="text-slate-400" />
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* Main Content View */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-white dark:bg-slate-950">
          {children}
        </main>
      </div>

      {/* Docked Audio Mini-Player */}
      {hasTracks && <AudioMiniPlayer />}

      {/* Command Palette Overlay */}
      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onOpenAbout={() => setAboutOpen(true)}
      />

      {/* About Modal Dialog */}
      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
      />
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-4 border-b border-slate-100 dark:border-slate-800/60 bg-white/50 dark:bg-slate-900/30 backdrop-blur-xs">
      <div className="flex min-w-0 items-start gap-2">
        <div className="mt-0.5 shrink-0">
          <BackButton />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {title}
          </h1>
          {subtitle && (
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400 leading-snug">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </div>
  )
}
