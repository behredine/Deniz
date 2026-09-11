// Root component: routes between pages based on the app store, sets up
// global keyboard shortcuts + background audio persistence.

import { useEffect } from 'react'
import { AppShell } from './components/layout/AppShell'
import { HomePage } from './pages/Home'
import { LibraryPage } from './pages/Library'
import { StudyPage } from './pages/Study'
import { KnowledgeMapPage } from './pages/KnowledgeMap'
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
import { detectPlatform } from './lib/platform'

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

      // Ctrl/Cmd+K — focus AI ask (toggles tutor panel in study)
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (doc) {
          useReader.getState().setPanel(true)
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
      // Ctrl/Cmd+Arrow — page nav
      if (mod && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        if (!doc || !useReader.getState().pages.length) return
        e.preventDefault()
        const cur = useReader.getState().currentPage
        useReader.getState().setPage(cur + (e.key === 'ArrowRight' ? 1 : -1))
        return
      }
      // Esc — exit distraction-free
      if (e.key === 'Escape' && useReader.getState().distractionFree) {
        useReader.getState().setDistraction(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setRoute])

  return (
    <AppShell>
      {route.name === 'home' && <HomePage />}
      {route.name === 'library' && <LibraryPage />}
      {route.name === 'study' && <StudyPage documentId={route.documentId} />}
      {route.name === 'map' && <KnowledgeMapPage documentId={route.documentId} />}
      {route.name === 'quizzes' && <QuizzesPage documentId={route.documentId} />}
      {route.name === 'progress' && <ProgressPage />}
      {route.name === 'notebooks' && <NotebooksPage />}
      {route.name === 'audio' && <AudioPage />}
      {route.name === 'settings' && <SettingsPage />}
    </AppShell>
  )
}