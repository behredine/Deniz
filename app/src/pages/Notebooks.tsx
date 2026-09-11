// Notebooks page (spec §21-22): generates a personalized study notebook
// from learning history, prioritizing weak concepts.

import { useState } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { queryAll } from '../lib/db'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge, ScoreBar } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatDuration } from '../lib/platform'
import { exportNotebookPdf } from '../lib/notebookPdf'
import { FileDown, Loader2, NotebookPen, Star } from 'lucide-react'

interface NotebookData {
  doc: { title: string; author?: string; pages: number; word_count: number; chapters_done: number }
  sections: { title: string; level: number; word_count: number; start_page?: number }[]
  strong: ConceptRow[]
  weak: ConceptRow[]
  asked: ConceptRow[]
  mistakes: MistakeRow[]
  attempts: { score: number; completed_at: string; total: number; correct: number }[]
  totals: { time_s: number; questions: number; pages_visited: number }
}

interface ConceptRow {
  name: string
  confidence: number
  times_asked: number
  quiz_correct: number
  quiz_total: number
  explanations: number
  definition?: string
}

interface MistakeRow {
  question: string
  chosen: string
  correct: string
  explanation?: string
  created_at: string
}

export function NotebooksPage() {
  const setRoute = useApp((s) => s.setRoute)
  const { documents } = useLibrary()
  const [data, setData] = useState<Record<string, NotebookData>>({})
  const [generating, setGenerating] = useState<Record<string, boolean>>({})

  const buildNotebook = async (docId: string) => {
    if (!docId || data[docId]) return
    setGenerating((g) => ({ ...g, [docId]: true }))
    try {
      const doc = await queryAll<NotebookData['doc']>('SELECT * FROM documents WHERE id = ?1', [docId])
      if (!doc[0]) return
      const sections = await queryAll<NotebookData['sections'][number]>(
        'SELECT title, level, word_count, start_page FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
        [docId],
      )
      const concepts = await queryAll<ConceptRow>(
        `SELECT c.name, l.confidence, l.times_asked, l.quiz_correct, l.quiz_total, l.explanations, c.definition
         FROM learner_concept_state l JOIN concepts c ON c.id = l.concept_id
         WHERE c.document_id = ?1`,
        [docId],
      )
      const rawMistakes = await queryAll<{
        question: string
        options: string
        correct_idx: number
        detail?: string
        explanation?: string
        created_at: string
      }>(
        `SELECT q.question, q.options, q.correct_idx, q.explanation, qe.detail, qe.created_at
         FROM learning_evidence qe
         JOIN quiz_questions q ON q.id = qe.question_id
         WHERE qe.document_id = ?1 AND qe.kind = 'quiz_answer' AND qe.value = 0
         ORDER BY qe.created_at DESC
         LIMIT 20`,
        [docId],
      )
      const mistakes: MistakeRow[] = rawMistakes.map((r) => {
        let options: string[] = []
        try {
          options = JSON.parse(r.options) as string[]
        } catch {
          /* noop */
        }
        let chosenIdx: number | undefined
        try {
          chosenIdx = (JSON.parse(r.detail ?? '{}') as { chosen?: number }).chosen
        } catch {
          /* noop */
        }
        return {
          question: r.question,
          chosen: chosenIdx !== undefined ? (options[chosenIdx] ?? '') : '',
          correct: options[r.correct_idx] ?? '',
          explanation: r.explanation,
          created_at: r.created_at,
        }
      })
      const attempts = await queryAll<NotebookData['attempts'][number]>(
        'SELECT score, completed_at, total, correct FROM quiz_attempts WHERE document_id = ?1 ORDER BY completed_at DESC LIMIT 30',
        [docId],
      )
      const t = await queryAll<{ time_s: number; pages: number }>(
        `SELECT COALESCE(SUM(s.duration_s),0) AS time_s, COALESCE(MAX(s.pages_visited),0) AS pages
         FROM study_sessions s WHERE s.document_id = ?1`,
        [docId],
      )
      const qs = await queryAll<{ n: number }>('SELECT COUNT(*) AS n FROM questions WHERE document_id = ?1', [docId])

      const sorted = [...concepts].sort((a, b) => a.confidence - b.confidence)
      const weak = sorted.filter((c) => c.confidence < 0.5).slice(0, 12)
      const strong = sorted.filter((c) => c.confidence >= 0.7).slice(0, 10)
      const asked = [...concepts].sort((a, b) => b.times_asked - a.times_asked).slice(0, 8)

      setData((prev) => ({
        ...prev,
        [docId]: {
          doc: doc[0],
          sections,
          strong,
          weak,
          asked,
          mistakes,
          attempts,
          totals: { time_s: t[0]?.time_s ?? 0, questions: qs[0]?.n ?? 0, pages_visited: t[0]?.pages ?? 0 },
        },
      }))
    } catch (e) {
      console.error(e)
    } finally {
      setGenerating((g) => ({ ...g, [docId]: false }))
    }
  }

  const exportPDF = async (nb: NotebookData) => {
    try {
      await exportNotebookPdf({
        docTitle: nb.doc.title,
        author: nb.doc.author,
        totals: nb.totals,
        sections: nb.sections,
        weak: nb.weak,
        strong: nb.strong.map((s) => ({ name: s.name })),
        mistakes: nb.mistakes.map((m) => ({ question: m.question, correct: m.correct })),
        attempts: nb.attempts,
      })
    } catch (e) {
      console.error(e)
      alert(`Could not export PDF: ${e instanceof Error ? e.message : 'PDF error'}`)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title="Notebooks" subtitle="Personalized study notebooks from your learning history" />
      <div className="px-6 pb-12">
        {documents.length === 0 && (
          <Card>
            <CardBody className="py-10 text-center text-sm text-slate-400">
              Add documents to generate study notebooks.
              <div className="mt-3">
                <Button variant="secondary" onClick={() => setRoute({ name: 'library' })}>
                  Go to library
                </Button>
              </div>
            </CardBody>
          </Card>
        )}

        <div className="space-y-4">
          {documents.map((d) => {
            const nb: NotebookData | undefined = data[d.id]
            const busy = generating[d.id]
            return (
              <Card key={d.id}>
                <CardHeader className="flex items-center justify-between">
                  <CardTitle>{d.title}</CardTitle>
                  <div className="flex items-center gap-1">
                    {nb && (
                      <Button variant="ghost" size="sm" onClick={() => void exportPDF(nb)}>
                        <FileDown size={13} /> Export PDF
                      </Button>
                    )}
                    {!nb && (
                      <Button size="sm" onClick={() => buildNotebook(d.id)} disabled={busy}>
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <NotebookPen size={13} />}
                        {busy ? 'Building…' : 'Generate notebook'}
                      </Button>
                    )}
                  </div>
                </CardHeader>
                {!nb ? (
                  <CardBody>
                    <p className="text-[12.5px] leading-relaxed text-slate-400">
                      Combines your study history, quiz performance, and the concepts you struggled
                      with into a complete personalized revision guide. Requires learning activity
                      (sessions, quizzes, questions) in this document.
                    </p>
                  </CardBody>
                ) : (
                  <NotebookPreview nb={nb} />
                )}
              </Card>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function NotebookPreview({ nb }: { nb: NotebookData }) {
  const isBlank = !nb.weak.length && !nb.attempts.length && nb.totals.time_s === 0
  return (
    <CardBody className="space-y-5 print:space-y-4">
      {isBlank && (
        <p className="rounded-lg bg-amber-500/10 p-3 text-[12.5px] text-amber-600 dark:text-amber-400">
          This notebook is minimal because we haven't seen much studying yet. Take quizzes and ask
          questions to get a personalized review guide.
        </p>
      )}

      <div className="grid grid-cols-3 gap-3">
        <MiniStat label="Study time" value={formatDuration(nb.totals.time_s)} />
        <MiniStat label="Questions asked" value={String(nb.totals.questions)} />
        <MiniStat label="Pages covered" value={String(nb.totals.pages_visited)} />
      </div>

      {nb.sections.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">2. Knowledge map</h4>
          <div className="max-h-48 space-y-0.5 overflow-y-auto font-mono text-[11.5px] text-slate-500 dark:text-slate-300">
            {nb.sections.map((s) => (
              <div key={s.title} style={{ paddingLeft: s.level * 10 }}>
                {s.level <= 1 ? '▸ ' : '  '} {s.title} <span className="text-slate-400">(p.{s.start_page ?? '?'})</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {nb.weak.length > 0 && (
        <section>
          <h4 className="mb-2 flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-rose-500">
            <Star size={11} /> Concepts I struggled with — prioritized
          </h4>
          <div className="space-y-2">
            {nb.weak.map((w) => (
              <div key={w.name} className="rounded-lg border border-rose-200/60 p-3 dark:border-rose-800/60">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-semibold">{w.name}</span>
                  <Badge tone="rose">{Math.round(w.confidence * 100)}% confidence</Badge>
                </div>
                <ScoreBar value={w.confidence} className="mt-2" />
                <div className="mt-1.5 text-[11.5px] text-slate-400">
                  {w.quiz_total > 0 && `Quiz ${w.quiz_correct}/${w.quiz_total}`}
                  {w.times_asked > 0 && ` · Asked ${w.times_asked}×`}
                  {w.explanations > 0 && ` · Explained ${w.explanations}×`}
                </div>
                {w.definition && <p className="mt-1.5 text-[12.5px] text-slate-600 dark:text-slate-300">{w.definition}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {nb.strong.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-500">Strong foundations</h4>
          <div className="flex flex-wrap gap-1.5">
            {nb.strong.map((s) => (
              <Badge key={s.name} tone="green">
                {s.name}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {nb.mistakes.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Common mistakes</h4>
          <ul className="list-inside list-disc space-y-1 text-[12.5px] text-slate-600 dark:text-slate-300">
            {nb.mistakes.slice(0, 6).map((m, i) => (
              <li key={i}>
                {m.question}
                <span className="ml-1 text-[11px] text-rose-400">— you confused these: correct={truncate(m.correct)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {nb.attempts.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Quiz performance</h4>
          <div className="space-y-1">
            {nb.attempts.slice(0, 8).map((a) => (
              <div key={a.completed_at} className="flex items-center gap-2">
                <ScoreBar value={a.score} className="w-32" />
                <span className="text-[11.5px]">
                  {a.correct}/{a.total} · {new Date(a.completed_at).toLocaleDateString()}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </CardBody>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
      <div className="text-sm font-semibold">{value}</div>
      <div className="text-[10px] text-slate-400">{label}</div>
    </div>
  )
}

function truncate(s: string | undefined): string {
  if (!s) return ''
  return s.length > 40 ? s.slice(0, 40) + '…' : s
}