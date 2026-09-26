// Progress page (spec §17-18, §20): learning profile, per-concept
// confidence from the learner model, study sessions, weak concepts.

import { useEffect, useState } from 'react'
import { queryAll } from '../lib/db'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { PageHeader } from '../components/layout/AppShell'
import { formatDuration } from '../lib/platform'
import { Badge } from '../components/ui/badge'
import { Clock, FileQuestion, Layers3, TrendingUp, BookOpenCheck } from 'lucide-react'
import { clsx } from 'clsx'

interface ConceptStat extends Record<string, unknown> {
  concept_id: string
  name: string
  document_id: string
  confidence: number
  times_asked: number
  quiz_correct: number
  quiz_total: number
  explanations: number
  times_missed: number
  doc_title: string
}

interface SessionRow {
  id: string
  document_id: string | null
  started_at: string
  duration_s: number
  pages_visited: number
  questions_asked: number
  quizzes_done: number
  doc_title: string | null
}

interface Totals {
  time_s: number
  questions: number
  attempts: number
  correct: number
  sessions: number
}

export function ProgressPage() {
  const [concepts, setConcepts] = useState<ConceptStat[]>([])
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [totals, setTotals] = useState<Totals>({
    time_s: 0,
    questions: 0,
    attempts: 0,
    correct: 0,
    sessions: 0,
  })

  useEffect(() => {
    void (async () => {
      const cons = await queryAll<ConceptStat>(
        `SELECT c.id AS concept_id, c.name, c.document_id, l.confidence, l.times_asked, l.quiz_correct, l.quiz_total,
                l.explanations, l.times_missed,
                (SELECT title FROM documents d WHERE d.id = c.document_id) AS doc_title
         FROM learner_concept_state l JOIN concepts c ON c.id = l.concept_id
         ORDER BY l.confidence ASC`,
      )
      setConcepts(cons)

      const sess = await queryAll<SessionRow>(
        `SELECT s.*, (SELECT title FROM documents d WHERE d.id = s.document_id) AS doc_title
         FROM study_sessions s ORDER BY s.started_at DESC LIMIT 20`,
      )
      setSessions(sess)

      const [t, q, at] = await Promise.all([
        queryAll<{ sum: number }>('SELECT COALESCE(SUM(duration_s),0) AS sum FROM study_sessions'),
        queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM questions'),
        queryAll<{ attempts: number; correct: number }>(
          'SELECT COUNT(*) AS attempts, COALESCE(SUM(correct),0) AS correct FROM quiz_attempts',
        ),
        queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM study_sessions'),
      ])
      setTotals({
        time_s: t[0]?.sum ?? 0,
        questions: q[0]?.n ?? 0,
        attempts: at[0]?.attempts ?? 0,
        correct: at[0]?.correct ?? 0,
        sessions: sess.length,
      })
    })()
  }, [])

  const streaks = classify(concepts)

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title="Progress" subtitle="Your learning profile" />

      <div className="grid grid-cols-4 gap-4 px-6 pb-6">
        <Stat icon={<Clock size={14} />} label="Study time" value={formatDuration(totals.time_s)} />
        <Stat icon={<FileQuestion size={14} />} label="Questions asked" value={String(totals.questions)} />
        <Stat icon={<BookOpenCheck size={14} />} label="Quiz answers" value={`${totals.correct}/${totals.attempts}`} />
        <Stat icon={<Layers3 size={14} />} label="Sessions" value={String(totals.sessions)} />
      </div>

      <div className="px-6 pb-12">
        <Card>
          <CardHeader>
            <CardTitle>Concept mastery</CardTitle>
          </CardHeader>
          <CardBody>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-500">Strong</h4>
            <ConfidenceList rows={streaks.strong} tone="green" empty="No strong concepts yet." />
            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-amber-500">Needs review</h4>
            <ConfidenceList rows={streaks.moderate} tone="amber" empty="Nothing flagged — nice." />
            <h4 className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-rose-500">Weak</h4>
            <ConfidenceList rows={streaks.weak} tone="rose" empty="No weak concepts. Great work!" />
          </CardBody>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle>Recent study sessions</CardTitle>
          </CardHeader>
          <CardBody>
            {sessions.length === 0 && (
              <p className="py-4 text-sm text-slate-400">No sessions yet. Open a document to start studying.</p>
            )}
            <table className="w-full text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400 dark:border-slate-800">
                  <th className="py-2 pr-3 font-medium">Book</th>
                  <th className="py-2 pr-3 font-medium">When</th>
                  <th className="py-2 pr-3 font-medium">Duration</th>
                  <th className="py-2 pr-3 font-medium">Pages</th>
                  <th className="py-2 font-medium">Questions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-b border-slate-50 dark:border-slate-800/50">
                    <td className="py-2.5 pr-3 font-medium">{s.doc_title ?? '—'}</td>
                    <td className="py-2.5 pr-3 text-slate-400">{new Date(s.started_at).toLocaleDateString()}</td>
                    <td className="py-2.5 pr-3">{formatDuration(s.duration_s)}</td>
                    <td className="py-2.5 pr-3">{s.pages_visited}</td>
                    <td className="py-2.5">{s.questions_asked}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

function ConfidenceList({ rows, tone, empty }: { rows: ConceptStat[]; tone: 'green' | 'amber' | 'rose'; empty: string }) {
  if (rows.length === 0) return <p className="mb-3 text-[12px] text-slate-400">{empty}</p>
  return (
    <div className="mb-2 space-y-1">
      {rows.slice(0, 10).map((r) => (
        <div
          key={r.concept_id}
          className="group flex w-full items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50"
        >
          <TrendingUp size={12} className={clsx('shrink-0 text-slate-300 group-hover:text-sky-500')} />
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{r.name}</span>
          <Badge tone={tone}>{Math.round(r.confidence * 100)}%</Badge>
          <span className="text-[10px] text-slate-400">
            {r.quiz_total > 0 ? `${r.quiz_correct}/${r.quiz_total} quiz` : r.times_asked ? `${r.times_asked} asked` : ''}
          </span>
        </div>
      ))}
    </div>
  )
}

function classify(rows: ConceptStat[]) {
  return {
    strong: rows.filter((r) => r.confidence >= 0.7),
    moderate: rows.filter((r) => r.confidence >= 0.4 && r.confidence < 0.7),
    weak: rows.filter((r) => r.confidence < 0.4),
  }
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <Card>
      <CardBody className="flex items-center gap-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400">{icon}</div>
        <div>
          <div className="text-sm font-semibold">{value}</div>
          <div className="text-[11px] text-slate-400">{label}</div>
        </div>
      </CardBody>
    </Card>
  )
}