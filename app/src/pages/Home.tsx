// Home screen (spec §28): continue studying, recent docs, today's stats,
// weak concepts.

import { useEffect, useState } from 'react'
import type { Document } from '../types'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { queryAll } from '../lib/db'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge, Progress } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatDuration } from '../lib/platform'
import { ArrowRight, BookOpen, Clock, Play, Plus, TrendingUp } from 'lucide-react'

export function HomePage() {
  const setRoute = useApp((s) => s.setRoute)
  const { documents, refresh } = useLibrary()
  const [stats, setStats] = useState({ today: 0, questions: 0 })
  const weak = useWeakConcepts()

  useEffect(() => {
    void refresh()
    void (async () => {
      const rows = await queryAll<{ sum: number }>(
        "SELECT COALESCE(SUM(duration_s),0) AS sum FROM study_sessions WHERE substr(started_at,1,10) = date('now')",
      )
      const qs = await queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM questions')
      setStats({ today: rows[0]?.sum ?? 0, questions: qs[0]?.n ?? 0 })
    })()
  }, [refresh])

  const lastDoc = documents.find((d) => Boolean(d.last_opened_at) || d.last_page > 1 || d.completion > 0) ?? documents[0]
  const recents = documents.slice(0, 4)

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title="Home" subtitle="Welcome back" />
      <div className="space-y-5 px-6 pb-10">
        <ContinueCard doc={lastDoc} onContinue={() => lastDoc && setRoute({ name: 'study', documentId: lastDoc.id })} />

        {/* Unified minimal study metrics bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white/70 px-5 py-3 shadow-xs dark:border-slate-800/80 dark:bg-slate-900/60 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Clock size={14} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{formatDuration(stats.today)}</span>
              <span className="text-xs text-slate-400">studied today</span>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800" />

          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <BookOpen size={14} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{documents.length}</span>
              <span className="text-xs text-slate-400">{documents.length === 1 ? 'document' : 'documents'}</span>
            </div>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-200 dark:bg-slate-800" />

          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp size={14} />
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{stats.questions}</span>
              <span className="text-xs text-slate-400">{stats.questions === 1 ? 'question' : 'questions'} answered</span>
            </div>
          </div>
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recent documents</CardTitle>
            <button onClick={() => setRoute({ name: 'library' })} className="text-xs text-blue-600 hover:underline dark:text-blue-400">
              View library
            </button>
          </CardHeader>
          <CardBody className="space-y-1">
            {recents.length === 0 && (
              <div className="flex flex-col items-center gap-3 py-6 text-center">
                <p className="text-sm text-slate-400">Your library is empty.</p>
                <Button onClick={() => setRoute({ name: 'library' })}>
                  <Plus size={14} /> Add your first document
                </Button>
              </div>
            )}
            {recents.map((d) => (
              <button
                key={d.id}
                onClick={() => setRoute({ name: 'study', documentId: d.id })}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-700 dark:text-slate-300">
                  {d.format}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{d.title}</div>
                  <div className="text-[11px] text-slate-400">
                    {d.pages > 0
                      ? `${d.pages} pages · ${Math.round(d.completion * 100)}% complete`
                      : `${d.format.toUpperCase()} · Ready to open`}
                  </div>
                </div>
                <ArrowRight size={14} className="text-slate-300" />
              </button>
            ))}
          </CardBody>
        </Card>

        {weak.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Weak concepts</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-wrap gap-2">
              {weak.map((w) => (
                <Badge key={w.concept_id} tone="rose">
                  {w.name} · {Math.round(w.confidence * 100)}%
                </Badge>
              ))}
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  )
}

function ContinueCard({ doc, onContinue }: { doc?: Document; onContinue: () => void }) {
  if (!doc) return null
  return (
    <Card className="border-emerald-500/20 bg-gradient-to-r from-emerald-500/5 via-transparent to-transparent">
      <CardBody className="relative flex items-center justify-between py-6">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Continue studying</div>
          <h2 className="text-base font-semibold">{doc.title}</h2>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span>Page {Math.max(1, doc.last_page)}</span>
            <Progress value={doc.completion} className="w-28" />
            <span>{Math.round(doc.completion * 100)}%</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={onContinue}>
            <Play size={14} /> Continue
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}


function useWeakConcepts() {
  const [weak, setWeak] = useState<
    { name: string; confidence: number; concept_id: string }[]
  >([])
  useEffect(() => {
    void (async () => {
      const rows = await queryAll<{ name: string; confidence: number; concept_id: string }>(
        `SELECT c.name, l.confidence, l.concept_id FROM learner_concept_state l
         JOIN concepts c ON c.id = l.concept_id
         ORDER BY l.confidence ASC LIMIT 6`,
      )
      setWeak(rows)
    })()
  }, [])
  return weak
}