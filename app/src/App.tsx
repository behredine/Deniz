// Root component: routes between pages based on the app store, sets up
// global keyboard shortcuts + background audio persistence.

import { useEffect } from 'react'
import { AppShell } from './components/layout/AppShell'
import { HomePage } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { StudyPage } from './pages/Study'
import { QuizzesPage } from './pages/Quizzes'
import { ProgressPage } from './pages/Progress'
import { NotebooksPage } from './pages/Notebooks'
import { ProjectsPage } from './pages/Projects'
import { AudioPage } from './pages/Audio'
import { SettingsPage } from './pages/Settings'
import { OnboardingPage } from './pages/Onboarding'
import { ToastContainer } from './components/layout/ToastContainer'
import { useApp } from './stores/useApp'
import { useReader } from './stores/useReader'
import { useAudio } from './stores/useAudio'
import { useAI } from './stores/useAI'
import { useLibrary } from './stores/useLibrary'
import { detectPlatform, setWindowFullscreen } from './lib/platform'
import { ErrorBoundary } from './components/layout/ErrorBoundary'
import { BrandIcon } from './components/ui/BrandIcon'
import { toast } from './stores/useToast'
import { initBackgroundUpdater } from './lib/updater'
import { trackAppInstalled, trackAppOpened, trackFeatureUsed, trackAppError } from './lib/telemetry'

export default function App() {
  const route = useApp((s) => s.route)
  const setRoute = useApp((s) => s.setRoute)
  const ready = useApp((s) => s.ready)

  useEffect(() => {
    void (async () => {
      const platform = await detectPlatform()
      useApp.getState().setPlatform(platform)
      await useApp.getState().loadSettings()
      await useAI.getState().loadProviders()
      await useLibrary.getState().refresh()
      await useAudio.getState().load()

      // Welcome tour only on first install (spec Fix 2)
      const firstRunCompleted = localStorage.getItem('firstRunCompleted') === 'true'
      const existingDocs = useLibrary.getState().documents.length > 0
      const currentVersion = '1.0.4'
      const lastVersion = localStorage.getItem('deniz_app_version')

      if (!firstRunCompleted && !existingDocs) {
        trackAppInstalled()
        setRoute({ name: 'onboarding' })
      } else {
        if (!firstRunCompleted && existingDocs) {
          localStorage.setItem('firstRunCompleted', 'true')
        }
        if (lastVersion && lastVersion !== currentVersion) {
          toast.info(`Updated to Deniz v${currentVersion}`, 'Your library and notes are up to date.')
        }
      }
      localStorage.setItem('deniz_app_version', currentVersion)
      trackAppOpened()

      useApp.getState().setReady(true)
      initBackgroundUpdater()
    })()
  }, [setRoute])

  useEffect(() => {
    const onError = (e: ErrorEvent) => {
      trackAppError(e.error || e.message, 'uncaught_error')
    }
    const onUnhandledRejection = (e: PromiseRejectionEvent) => {
      trackAppError(String(e.reason), 'unhandled_promise')
    }
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onUnhandledRejection)
    return () => {
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
    }
  }, [])

  useEffect(() => {
    if (route.name === 'study') trackFeatureUsed('reader')
    else if (route.name === 'notebooks') trackFeatureUsed('notebook')
    else if (route.name === 'projects') trackFeatureUsed('projects')
    else if (route.name === 'quizzes') trackFeatureUsed('quiz')
    else if (route.name === 'audio') trackFeatureUsed('audio')
    else if (route.name === 'library') trackFeatureUsed('library')
  }, [route.name])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const { document: doc } = useReader.getState()

      // Ctrl/Cmd+J or Ctrl/Cmd+Shift+K — toggle AI tutor side panel when reading
      if ((mod && e.key.toLowerCase() === 'j') || (mod && e.shiftKey && e.key.toLowerCase() === 'k')) {
        e.preventDefault()
        if (doc) {
          const cur = useReader.getState().panelOpen
          useReader.getState().setPanel(!cur)
        }
        return
      }
      // Ctrl/Cmd+Shift+Q — quick quiz
      if (mod && e.shiftKey && e.key.toLowerCase() === 'q') {
        e.preventDefault()
        if (doc) setRoute({ name: 'quizzes', documentId: doc.id })
        return
      }
      // Space — play/pause audio (unless typing)
      if (e.key === ' ') {
        const target = e.target as HTMLElement
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return
        e.preventDefault()
        useAudio.getState().toggle()
        return
      }
      // F or F11 — toggle Fullscreen Focus Mode (when reading and not typing)
      if ((e.key.toLowerCase() === 'f' && !mod && !e.altKey) || e.key === 'F11') {
        const target = e.target as HTMLElement
        if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && !target.isContentEditable) {
          if (doc) {
            e.preventDefault()
            const next = !useReader.getState().distractionFree
            useReader.getState().setDistraction(next)
            void setWindowFullscreen(next)
            return
          }
        }
      }
      // Ctrl/Cmd+Arrow — page nav
      if (mod && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        if (!doc || !useReader.getState().pages.length) return
        e.preventDefault()
        const cur = useReader.getState().currentPage
        useReader.getState().setPage(cur + (e.key === 'ArrowRight' ? 1 : -1))
        return
      }
      // Esc — close open panels first, then exit fullscreen focus,
      // and only then fall back to leaving the current page.
      if (e.key === 'Escape') {
        const readerState = useReader.getState()
        if (readerState.panelFullscreen) {
          e.preventDefault()
          readerState.setPanelFullscreen(false)
          return
        }
        if (readerState.panelOpen) {
          e.preventDefault()
          readerState.setPanel(false)
          return
        }
        if (readerState.outlineOpen) {
          e.preventDefault()
          readerState.setOutline(false)
          return
        }
        if (readerState.distractionFree) {
          e.preventDefault()
          readerState.setDistraction(false)
          void setWindowFullscreen(false)
          return
        }
        if (useApp.getState().canGoBack()) {
          e.preventDefault()
          useApp.getState().goBack()
          return
        }
      }
      // Alt+Left — go back one page in the app's navigation history.
      if (e.altKey && !mod && e.key === 'ArrowLeft') {
        if (!useApp.getState().canGoBack()) return
        e.preventDefault()
        useApp.getState().goBack()
        return
      }
    }

    const onFsChange = () => {
      if (!document.fullscreenElement && useReader.getState().distractionFree) {
        useReader.getState().setDistraction(false)
      }
    }

    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFsChange)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFsChange)
    }
  }, [setRoute])

  if (!ready) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50 dark:bg-slate-950 select-none">
        <BrandIcon variant="standalone" size={80} className="animate-pulse" />
        <p className="mt-4 text-xs font-medium text-slate-500 dark:text-slate-400 tracking-wide">
          Getting things ready…
        </p>
      </div>
    )
  }

  return (
    <>
      <AppShell>
        <ErrorBoundary>
          {route.name === 'home' && <HomePage />}
          {route.name === 'library' && <LibraryPage />}
          {route.name === 'study' && <StudyPage key={route.documentId} documentId={route.documentId} />}
          {route.name === 'quizzes' && <QuizzesPage documentId={route.documentId} />}
          {route.name === 'progress' && <ProgressPage />}
          {route.name === 'notebooks' && <NotebooksPage documentId={route.documentId} />}
          {route.name === 'projects' && <ProjectsPage documentId={route.documentId} />}
          {route.name === 'audio' && <AudioPage />}
          {route.name === 'settings' && <SettingsPage />}
          {route.name === 'onboarding' && <OnboardingPage />}
        </ErrorBoundary>
      </AppShell>
      <ToastContainer />
    </>
  )
}