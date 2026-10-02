// Root component: routes between pages based on the app store, sets up
// global keyboard shortcuts + background audio persistence.

import { useEffect } from 'react'
import { AppShell } from './components/layout/AppShell'
import { HomePage } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { StudyPage } from './pages/Study'
import { SmartContentsPage } from './pages/SmartContents'
import { QuizzesPage } from './pages/Quizzes'
import { ProgressPage } from './pages/Progress'
import { NotebooksPage } from './pages/Notebooks'
import { AudioPage } from './pages/Audio'
import { SettingsPage } from './pages/Settings'
import { useApp } from './stores/useApp'
import { useReader } from './stores/useReader'
import { useAudio } from './stores/useAudio'
import { useAI } from './stores/useAI'
import { useLibrary } from './stores/useLibrary'
import { detectPlatform, setWindowFullscreen } from './lib/platform'

import { ErrorBoundary } from './components/layout/ErrorBoundary'

export default function App() {
  const route = useApp((s) => s.route)
  const setRoute = useApp((s) => s.setRoute)

  useEffect(() => {
    void (async () => {
      const platform = await detectPlatform()
      useApp.getState().setPlatform(platform)
      await useApp.getState().loadSettings()
      await useAI.getState().loadProviders()
      await useLibrary.getState().refresh()
      await useAudio.getState().load()
      useApp.getState().setReady(true)
    })()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey
      const { document: doc } = useReader.getState()

      // Ctrl/Cmd+K — toggle AI tutor side panel
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (doc) {
          const cur = useReader.getState().panelOpen
          useReader.getState().setPanel(!cur)
        } else {
          setRoute({ name: 'library' })
        }
        return
      }
      // Ctrl/Cmd+Shift+M — knowledge map
      if (mod && e.shiftKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        if (doc) setRoute({ name: 'map', documentId: doc.id })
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

  return (
    <AppShell>
      <ErrorBoundary>
        {route.name === 'home' && <HomePage />}
        {route.name === 'library' && <LibraryPage />}
        {route.name === 'study' && <StudyPage key={route.documentId} documentId={route.documentId} />}
        {route.name === 'map' && <SmartContentsPage documentId={route.documentId} />}
        {route.name === 'quizzes' && <QuizzesPage documentId={route.documentId} />}
        {route.name === 'progress' && <ProgressPage />}
        {route.name === 'notebooks' && <NotebooksPage documentId={route.documentId} />}
        {route.name === 'audio' && <AudioPage />}
        {route.name === 'settings' && <SettingsPage />}
      </ErrorBoundary>
    </AppShell>
  )
}