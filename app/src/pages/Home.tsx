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

  const lastDoc = documents[0]
  const recents = documents.slice(0, 4)

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title="Home" subtitle="Welcome back" />
      <div className="space-y-5 px-6 pb-10">
        <ContinueCard doc={lastDoc} onContinue={() => lastDoc && setRoute({ name: 'study', documentId: lastDoc.id })} />

        <div className="grid grid-cols-3 gap-4">
          <StatCard icon={<Clock size={15} />} label="Today" value={formatDuration(stats.today)} tone="sky" />
          <StatCard icon={<BookOpen size={15} />} label="Documents" value={String(documents.length)} tone="teal" />
          <StatCard icon={<TrendingUp size={15} />} label="Questions asked" value={String(stats.questions)} tone="emerald" />
        </div>

        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Recent documents</CardTitle>
            <button onClick={() => setRoute({ name: 'library' })} className="text-xs text-sky-600 hover:underline dark:text-sky-400">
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
                    {d.pages} pages · {Math.round(d.completion * 100)}% complete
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
    <Card className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-sky-500/12 via-cyan-500/8 to-teal-500/8" />
      <CardBody className="relative flex items-center justify-between py-6">
        <div className="space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">Continue studying</div>
          <h2 className="text-base font-semibold">{doc.title}</h2>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span>Page {doc.last_page + 1}</span>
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

function StatCard({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  const tones: Record<string, string> = {
    indigo: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    sky: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
    teal: 'bg-teal-500/10 text-teal-600 dark:text-teal-400',
    emerald: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  }
  return (
    <Card>
      <CardBody className="flex items-center gap-3">
        <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${tones[tone]}`}>{icon}</div>
        <div>
          <div className="text-sm font-semibold">{value}</div>
          <div className="text-[11px] text-slate-400">{label}</div>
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