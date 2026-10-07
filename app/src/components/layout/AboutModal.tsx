import { useApp } from '../../stores/useApp'
import { BrandIcon } from '../ui/BrandIcon'
import { Button } from '../ui/button'
import { X, Sparkles, CheckCircle2, RefreshCw, ArrowDownCircle, AlertCircle } from 'lucide-react'
import { useUpdaterStore } from '../../lib/updater'

function AboutUpdaterSection() {
  const { status, updateInfo, downloadProgress, errorMessage, checkForUpdate, downloadAndInstallUpdate } =
    useUpdaterStore()

  if (status === 'checking') {
    return (
      <div className="flex items-center justify-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800/80 p-2 text-xs text-slate-500">
        <RefreshCw size={13} className="animate-spin text-emerald-500" />
        <span>Checking for updates...</span>
      </div>
    )
  }

  if (status === 'downloading') {
    return (
      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-200 space-y-1.5">
        <div className="flex justify-between font-medium">
          <span>Downloading update...</span>
          <span>{downloadProgress}%</span>
        </div>
        <div className="h-1.5 w-full bg-emerald-200 dark:bg-emerald-950 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-500 rounded-full transition-all duration-200"
            style={{ width: `${downloadProgress}%` }}
          />
        </div>
      </div>
    )
  }

  if (status === 'available' && updateInfo) {
    return (
      <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-2.5 text-xs text-emerald-800 dark:text-emerald-200 space-y-2">
        <div className="flex items-center justify-between font-semibold">
          <span className="flex items-center gap-1.5">
            <ArrowDownCircle size={14} className="text-emerald-500" />
            Deniz v{updateInfo.version} Available
          </span>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => void downloadAndInstallUpdate()}
          className="w-full text-xs py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          Download & Install Update
        </Button>
      </div>
    )
  }

  if (status === 'error') {
    return (
      <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/80 p-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
        <span className="flex items-center gap-1.5">
          <AlertCircle size={13} />
          {errorMessage || 'Update check failed'}
        </span>
        <button
          onClick={() => void checkForUpdate({ silent: false })}
          className="font-medium underline hover:no-underline text-xs"
        >
          Retry
        </button>
      </div>
    )
  }

  if (status === 'up-to-date') {
    return (
      <div className="flex items-center justify-between rounded-lg bg-slate-100 dark:bg-slate-800/80 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
        <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
          <CheckCircle2 size={13} /> Deniz is up to date (v1.0.0)
        </span>
        <button
          onClick={() => void checkForUpdate({ silent: false })}
          className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline"
        >
          Check again
        </button>
      </div>
    )
  }

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void checkForUpdate({ silent: false })}
      className="w-full gap-1.5 text-xs py-2"
    >
      <RefreshCw size={12} className="text-slate-400" />
      Check for Updates
    </Button>
  )
}

export function AboutModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const { setRoute } = useApp()

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in-0 duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top header with close button */}
        <div className="relative flex flex-col items-center pt-8 pb-5 px-6 text-center border-b border-slate-100 dark:border-slate-800/80">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            <X size={16} />
          </button>

          {/* Large Glossy macOS Icon */}
          <div className="relative mb-3 flex items-center justify-center">
            <BrandIcon variant="standalone" size={88} className="drop-shadow-lg" />
          </div>

          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Deniz
          </h2>
          <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 mt-0.5 uppercase tracking-wider">
            Active Reading & Study Companion
          </p>
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Version 1.0.0
          </span>
        </div>

        {/* Content body */}
        <div className="p-6 space-y-4 text-xs text-slate-600 dark:text-slate-300">
          <p className="leading-relaxed">
            Deniz is built to help you learn and retain information from books, academic textbooks, and research papers. Instead of passively scanning pages, Deniz turns your reading into an active study experience.
          </p>

          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-800/50">
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200">Distraction-Free Reading</div>
              <p className="text-[11px] text-slate-400 mt-0.5">High-comfort reading for PDF, EPUB, and documents with clean typography and full focus.</p>
            </div>
            <div className="border-t border-slate-200/50 dark:border-slate-700/50 pt-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Automated Study Notebooks</div>
              <p className="text-[11px] text-slate-400 mt-0.5">Creates textbook-quality synthesis notes with mathematical formulas and conceptual diagrams.</p>
            </div>
            <div className="border-t border-slate-200/50 dark:border-slate-700/50 pt-2">
              <div className="font-semibold text-slate-800 dark:text-slate-200">Active Recall Quizzes</div>
              <p className="text-[11px] text-slate-400 mt-0.5">Practice questions reinforce key concepts so you remember what you read long-term.</p>
            </div>
            <div className="border-t border-slate-200/50 dark:border-slate-700/50 pt-2 flex items-center justify-between">
              <span className="text-slate-400">100% Private</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                <CheckCircle2 size={12} className="text-emerald-500" /> Files stay on your computer
              </span>
            </div>
          </div>

          {/* User actions */}
          <div className="pt-1 space-y-2">
            <AboutUpdaterSection />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                onClose()
                setRoute({ name: 'onboarding' })
              }}
              className="w-full gap-1.5 text-xs py-2"
            >
              <Sparkles size={13} className="text-emerald-500" />
              Take the Feature Tour
            </Button>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 bg-slate-50/50 px-6 py-3 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:bg-slate-900/50">
          <span>Copyright © 2026 Deniz · Free for personal and academic study</span>
        </div>
      </div>
    </div>
  )
}
