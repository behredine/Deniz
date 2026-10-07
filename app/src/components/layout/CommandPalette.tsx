import { useEffect, useRef, useState } from 'react'
import { useApp } from '../../stores/useApp'
import { useLibrary } from '../../stores/useLibrary'
import { useReader } from '../../stores/useReader'
import { setWindowFullscreen, isWindowFullscreen } from '../../lib/platform'
import {
  BookOpen,
  FileText,
  Home,
  Info,
  Library,
  ListChecks,
  Mic2,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  Maximize2,
  X,
} from 'lucide-react'
import { BrandIcon } from '../ui/BrandIcon'
import { toast } from '../../stores/useToast'
import { clsx } from 'clsx'

interface CommandItem {
  id: string
  title: string
  subtitle?: string
  icon: React.ComponentType<{ size?: number; className?: string }>
  section: 'Navigation' | 'Actions' | 'Documents'
  action: () => void
  shortcut?: string
}

export function CommandPalette({
  open,
  onClose,
  onOpenAbout,
}: {
  open: boolean
  onClose: () => void
  onOpenAbout?: () => void
}) {
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const { setRoute, settings, setSettings } = useApp()
  const { documents } = useLibrary()
  const { document: currentDoc } = useReader()

  useEffect(() => {
    if (open) {
      setQuery('')
      setSelectedIndex(0)
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [open])

  // Build command list based on state and query
  const navCommands: CommandItem[] = [
    {
      id: 'nav-home',
      title: 'Go to Home',
      subtitle: 'Overview, recent reading, and study streaks',
      icon: Home,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'home' })
        onClose()
      },
    },
    {
      id: 'nav-library',
      title: 'Go to Library',
      subtitle: 'Manage local documents, books, and imports',
      icon: Library,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'library' })
        onClose()
      },
    },
    {
      id: 'nav-study',
      title: 'Open Reader',
      subtitle: currentDoc ? `Current: ${currentDoc.title}` : 'Open last active document',
      icon: BookOpen,
      section: 'Navigation',
      action: () => {
        if (currentDoc) setRoute({ name: 'study', documentId: currentDoc.id })
        else setRoute({ name: 'library' })
        onClose()
      },
    },
    {
      id: 'nav-quizzes',
      title: 'Go to Quizzes',
      subtitle: 'Active recall questions and flashcards',
      icon: ListChecks,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'quizzes', documentId: currentDoc?.id })
        onClose()
      },
    },
    {
      id: 'nav-progress',
      title: 'Go to Progress',
      subtitle: 'Reading statistics, retention, and comprehension',
      icon: TrendingUp,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'progress' })
        onClose()
      },
    },
    {
      id: 'nav-notebooks',
      title: 'Go to Notebooks',
      subtitle: 'AI generated notes, synthesis, and exports',
      icon: NotebookPen,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'notebooks', documentId: currentDoc?.id })
        onClose()
      },
    },
    {
      id: 'nav-audio',
      title: 'Go to Audio Player',
      subtitle: 'Audiobooks, text-to-speech, and soundscapes',
      icon: Mic2,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'audio' })
        onClose()
      },
    },
    {
      id: 'nav-settings',
      title: 'Settings',
      subtitle: 'Preferences, AI providers, typography & theme',
      icon: Settings,
      section: 'Navigation',
      action: () => {
        setRoute({ name: 'settings' })
        onClose()
      },
    },
    {
      id: 'help-tour',
      title: 'Take the Welcome Tour',
      subtitle: 'Review features and personalize workspace settings',
      icon: Sparkles,
      section: 'Actions',
      action: () => {
        setRoute({ name: 'onboarding' })
        onClose()
      },
    },
    {
      id: 'help-diagnostic',
      title: 'Copy Diagnostic Info',
      subtitle: 'Copy system diagnostics to clipboard for troubleshooting',
      icon: Info,
      section: 'Actions',
      action: () => {
        const info = `Deniz v0.3.4\nPlatform: ${window.navigator.userAgent}\nScreen: ${window.innerWidth}x${window.innerHeight}\nTime: ${new Date().toISOString()}`
        void navigator.clipboard.writeText(info)
        toast.success('Diagnostic info copied to clipboard')
        onClose()
      },
    },
  ]

  const actionCommands: CommandItem[] = [
    {
      id: 'action-theme',
      title: settings.theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme',
      subtitle: 'Toggle interface surface styling',
      icon: settings.theme === 'dark' ? Sun : Moon,
      section: 'Actions',
      action: () => {
        const next = settings.theme === 'dark' ? 'light' : 'dark'
        void setSettings({ theme: next })
        onClose()
      },
      shortcut: 'Theme',
    },
    {
      id: 'action-fullscreen',
      title: 'Toggle Fullscreen Mode',
      subtitle: 'Distraction-free reading view',
      icon: Maximize2,
      section: 'Actions',
      action: () => {
        const fs = isWindowFullscreen()
        void setWindowFullscreen(!fs)
        onClose()
      },
      shortcut: 'F11',
    },
    {
      id: 'action-import',
      title: 'Import Document',
      subtitle: 'Add PDF, EPUB, DOCX or TXT to library',
      icon: Plus,
      section: 'Actions',
      action: () => {
        setRoute({ name: 'library' })
        onClose()
      },
    },
    {
      id: 'action-about',
      title: 'About Deniz',
      subtitle: 'Version 0.3.4, system info, architecture & credits',
      icon: Info,
      section: 'Actions',
      action: () => {
        onClose()
        onOpenAbout?.()
      },
    },
  ]

  const docCommands: CommandItem[] = documents.map((doc) => ({
    id: `doc-${doc.id}`,
    title: doc.title,
    subtitle: `${doc.pages} pages · ${doc.format.toUpperCase()} · ${Math.round(doc.completion * 100)}% done`,
    icon: FileText,
    section: 'Documents',
    action: () => {
      setRoute({ name: 'study', documentId: doc.id })
      onClose()
    },
  }))

  const allItems = [...navCommands, ...actionCommands, ...docCommands]

  const filteredItems = allItems.filter((item) => {
    if (!query.trim()) return true
    const q = query.toLowerCase()
    return (
      item.title.toLowerCase().includes(q) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q))
    )
  })

  // Keyboard navigation
  useEffect(() => {
    if (!open) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setSelectedIndex((prev) =>
          prev <= 0 ? Math.max(0, filteredItems.length - 1) : prev - 1,
        )
      } else if (e.key === 'Enter') {
        e.preventDefault()
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, filteredItems, selectedIndex, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in-0 duration-150">
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search header */}
        <div className="flex items-center gap-3 border-b border-slate-200/80 px-4 py-3 dark:border-slate-800/80">
          <BrandIcon variant="small" size={20} className="shrink-0" />
          <Search className="h-4 w-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setSelectedIndex(0)
            }}
            placeholder="Search commands, pages, or books..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 dark:border-slate-700 dark:text-slate-500">
            ESC
          </kbd>
        </div>

        {/* Results list */}
        <div ref={listRef} className="max-h-[360px] overflow-y-auto p-2 space-y-1">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No matching commands or documents found.
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === selectedIndex
              const Icon = item.icon
              return (
                <div
                  key={item.id}
                  onClick={() => item.action()}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={clsx(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm cursor-pointer transition-colors',
                    isSelected
                      ? 'bg-emerald-500/10 text-emerald-900 dark:text-emerald-300 font-medium'
                      : 'text-slate-700 hover:bg-slate-100/70 dark:text-slate-300 dark:hover:bg-slate-800/60',
                  )}
                >
                  <div
                    className={clsx(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-md',
                      isSelected
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400',
                    )}
                  >
                    <Icon size={15} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="truncate">{item.title}</span>
                      {item.shortcut && (
                        <span className="text-[10px] font-mono text-slate-400 ml-2">
                          {item.shortcut}
                        </span>
                      )}
                    </div>
                    {item.subtitle && (
                      <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between border-t border-slate-200/80 bg-slate-50/60 px-4 py-2 text-[11px] text-slate-400 dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Select</span>
            <span>ESC Close</span>
          </div>
          <span className="font-medium text-emerald-600 dark:text-emerald-400">Deniz v0.3.4</span>
        </div>
      </div>
    </div>
  )
}
