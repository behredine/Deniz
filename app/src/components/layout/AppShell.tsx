// App shell: left navigation rail + main content area + persistent audio
// mini-player docked at the bottom.

import type { Route } from '../../stores/useApp'
import { useApp } from '../../stores/useApp'
import { useAudio } from '../../stores/useAudio'
import { useReader } from '../../stores/useReader'
import { clsx } from 'clsx'
import {
  BookOpen, Home, Library, ListChecks, Mic2, NotebookPen, PanelLeftClose, PanelLeftOpen,
  Settings, TrendingUp,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { AudioMiniPlayer } from '../audio/AudioMiniPlayer'
import { BackButton } from './BackButton'
import { WaterWaveMark } from '../ui/WaterWaveMark'

const NAV: { route: Route['name']; label: string; icon: typeof Home }[] = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'library', label: 'Library', icon: Library },
  { route: 'study', label: 'Study', icon: BookOpen },
  { route: 'quizzes', label: 'Quizzes', icon: ListChecks },
  { route: 'progress', label: 'Progress', icon: TrendingUp },
  { route: 'notebooks', label: 'Notebooks', icon: NotebookPen },
  { route: 'audio', label: 'Audio', icon: Mic2 },
  { route: 'settings', label: 'Settings', icon: Settings },
]

export function AppShell({ children }: { children: React.ReactNode }) {
  const { route, setRoute } = useApp()
  const { distractionFree } = useReader()
  const hasTracks = useAudio((s) => s.tracks.length > 0)
  const [collapsed, setCollapsed] = useState(false)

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

  if (distractionFree) return <>{children}</>

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <aside
        className={clsx(
          'flex shrink-0 flex-col border-r border-slate-200/80 bg-white transition-all duration-200 dark:border-slate-800/80 dark:bg-slate-900',
          collapsed ? 'w-[54px]' : 'w-52',
        )}
      >
        <div className="flex h-13 shrink-0 items-center gap-1 px-2.5">
          {collapsed ? (
            // The 54px rail has room for one control only, so the expander
            // stands in for the brand row rather than competing with it.
            <button
              onClick={() => setCollapsed(false)}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              aria-expanded={false}
              aria-controls="app-sidebar-nav"
              className="flex h-8.5 w-full items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
            >
              <PanelLeftOpen size={16} className="shrink-0" />
            </button>
          ) : (
            <>
              <button
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 pl-1 text-left transition-opacity hover:opacity-90"
                onClick={() => setRoute({ name: 'home' })}
                title="Deniz — Sea of Learning"
              >
                <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-teal-300 dark:bg-slate-700">
                  <WaterWaveMark size={19} />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="text-[14.5px] font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Deniz
                  </span>
                  <span className="text-[9px] font-semibold tracking-widest uppercase text-slate-400 -mt-0.5">
                    Sea of Learning
                  </span>
                </div>
              </button>
              <button
                onClick={() => setCollapsed(true)}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                aria-expanded
                aria-controls="app-sidebar-nav"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200"
              >
                <PanelLeftClose size={16} />
              </button>
            </>
          )}
        </div>

        <nav id="app-sidebar-nav" className="flex-1 space-y-0.5 px-2 py-2">
          {NAV.map((item) => {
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
                  'flex h-8.5 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors',
                  isStudyish
                    ? 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-slate-100 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100',
                )}
              >
                <Icon size={16} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            )
          })}
        </nav>
      </aside>

      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {children}
      </main>

      {hasTracks && <AudioMiniPlayer />}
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
    <div className="flex items-center justify-between gap-3 px-6 pt-5 pb-4">
      <div className="flex min-w-0 items-start gap-2">
        <div className="mt-0.5 shrink-0">
          <BackButton />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="text-[13px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">{actions}</div>
    </div>
  )
}

export function EmptyPage({ effect }: { effect: () => void }) {
  useEffect(() => {
    effect()
  }, [effect])
  return <div className="flex flex-1 items-center justify-center text-sm text-slate-400" />
}
