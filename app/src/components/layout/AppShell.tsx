// App shell: left navigation rail + main content area + persistent audio
// mini-player docked at the bottom.

import type { Route } from '../../stores/useApp'
import { useApp } from '../../stores/useApp'
import { useAudio } from '../../stores/useAudio'
import { useReader } from '../../stores/useReader'
import { clsx } from 'clsx'
import {
  BookOpen, Brain, Home, Library, ListChecks, Mic2, NotebookPen, Settings, TrendingUp,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { AudioMiniPlayer } from '../audio/AudioMiniPlayer'

const NAV: { route: Route['name']; label: string; icon: typeof Home }[] = [
  { route: 'home', label: 'Home', icon: Home },
  { route: 'library', label: 'Library', icon: Library },
  { route: 'study', label: 'Study', icon: BookOpen },
  { route: 'map', label: 'Knowledge Map', icon: Brain },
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
    if (name === 'map') {
      const doc = useReader.getState().document
      if (doc) setRoute({ name: 'map', documentId: doc.id })
      else setRoute({ name: 'library' })
      return
    }
    setRoute({ name } as Route)
  }

  if (distractionFree) return <>{children}</>

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
      <aside
        className={clsx(
          'flex shrink-0 flex-col border-r border-slate-200 bg-white transition-all duration-200 dark:border-slate-800 dark:bg-slate-900',
          collapsed ? 'w-[52px]' : 'w-48',
        )}
      >
        <button
          className="flex h-12 items-center gap-2.5 px-3 text-left"
          onClick={() => setRoute({ name: 'home' })}
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
            <BookOpen size={15} strokeWidth={2.5} />
          </div>
          {!collapsed && (
            <span className="text-[15px] font-semibold tracking-tight">Deniz</span>
          )}
        </button>

        <nav className="flex-1 space-y-0.5 px-2 py-2">
          {NAV.map((item) => {
            const Icon = item.icon
            const isStudyish =
              (currentName === 'study' && item.route === 'study') ||
              (currentName === 'map' && item.route === 'map') ||
              currentName === item.route
            return (
              <button
                key={item.route}
                onClick={() => handleNav(item.route)}
                title={item.label}
                className={clsx(
                  'flex h-8.5 items-center gap-2.5 rounded-lg px-2 text-[13px] font-medium transition-colors',
                  isStudyish
                    ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100',
                )}
              >
                <Icon size={16} className="shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </button>
            )
          })}
        </nav>

        <button
          onClick={() => setCollapsed(!collapsed)}
          className="m-2 rounded-md border border-slate-200 py-1 text-[11px] text-slate-400 hover:text-slate-600 dark:border-slate-700 dark:hover:text-slate-200"
        >
          {collapsed ? '»' : '«'}
        </button>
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
    <div className="flex items-center justify-between px-6 pt-5 pb-4">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-[13px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2">{actions}</div>
    </div>
  )
}

export function EmptyPage({ effect }: { effect: () => void }) {
  useEffect(() => {
    effect()
  }, [effect])
  return <div className="flex flex-1 items-center justify-center text-sm text-slate-400" />
}