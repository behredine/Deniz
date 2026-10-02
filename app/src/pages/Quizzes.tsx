// Quizzes page (spec §16): chapter/section quizzes + quick quiz generator.
// Difficulty adapts to learner state (concept confidence from history).

import { useCallback, useEffect, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { useAI } from '../stores/useAI'
import { queryAll, genId, timestamp } from '../lib/db'
import { retrieveQuizContext } from '../lib/retrieval'
import { generateQuiz } from '../lib/ai'
import { recordQuizAnswer, persistQuiz } from '../lib/learning'
import type { Quiz, QuizQuestion, QuizAttempt, DocumentSection } from '../types'
import { Button } from '../components/ui/button'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge, ScoreBar } from '../components/ui/badge'
import { PageHeader } from '../components/layout/AppShell'
import { CheckCircle2, XCircle, Loader2, Sparkles, Target } from 'lucide-react'
import { clsx } from 'clsx'

export function QuizzesPage({ documentId }: { documentId?: string }) {
  const setRoute = useApp((s) => s.setRoute)
  const { documents } = useLibrary()
  const ai = useAI()
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [answers, setAnswers] = useState<Map<string, number>>(new Map())
  const [submitted, setSubmitted] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [pastQuizzes, setPastQuizzes] = useState<(Quiz & { q: number; quiz_attempt: number | null })[]>([])
  const [loadingPastQuizId, setLoadingPastQuizId] = useState<string | null>(null)
  const [lastAttempt, setLastAttempt] = useState<QuizAttempt | null>(null)
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [selectedSectionId, setSelectedSectionId] = useState<string>('auto')

  const scopeId = documentId ?? documents[0]?.id

  useEffect(() => {
    void (async () => {
      const quizes = await queryAll<Quiz & { q: number; quiz_attempt: number | null }>(
        `SELECT q.*,
                (SELECT COUNT(*) FROM quiz_questions qq WHERE qq.quiz_id = q.id) AS q,
                (SELECT score FROM quiz_attempts qa WHERE qa.quiz_id = q.id ORDER BY qa.completed_at DESC LIMIT 1) AS quiz_attempt
         FROM quizzes q
         WHERE (?1 IS NULL OR q.document_id = ?1) ORDER BY q.created_at DESC LIMIT 20`,
        [scopeId ?? null],
      )
      setPastQuizzes(quizes)
    })()
  }, [scopeId, submitted])

  useEffect(() => {
    if (!scopeId) {
      setSections([])
      return
    }
    void (async () => {
      const secs = await queryAll<DocumentSection>(
        'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index ASC',
        [scopeId],
      )
      const frontMatterRegex =
        /^(cover|title\b|copyright|dedication|table of contents|contents|brief contents|preface|foreword|acknowledg|about the author|author bio|praise|colophon|half title|front matter)/i
      const educational = secs.filter((s) => !frontMatterRegex.test(s.title.trim()))
      setSections(educational)
    })()
  }, [scopeId])

  const handleTakeAgain = async (pq: Quiz & { q: number; quiz_attempt: number | null }) => {
    setLoadingPastQuizId(pq.id)
    try {
      const rawQs = await queryAll<{
        id: string
        quiz_id: string
        concept_id?: string
        question: string
        options: string | string[]
        correct_idx: number
        explanation?: string
        order_index: number
      }>(
        'SELECT * FROM quiz_questions WHERE quiz_id = ?1 ORDER BY order_index',
        [pq.id],
      )
      const questions: QuizQuestion[] = rawQs.map((q) => ({
        ...q,
        options: parseOptions(q.options),
      }))

      if (questions.length === 0) {
        alert('This quiz has no recorded questions.')
        return
      }

      setQuiz({
        id: pq.id,
        document_id: pq.document_id,
        section_id: pq.section_id,
        title: pq.title,
        kind: pq.kind,
        difficulty: pq.difficulty,
        created_at: pq.created_at,
        questions,
      })
      setAnswers(new Map())
      setSubmitted(false)
      setLastAttempt(null)
    } catch (err) {
      console.error('Failed to load past quiz:', err)
      alert('Could not load this quiz. Please try again.')
    } finally {
      setLoadingPastQuizId(null)
    }
  }

  const startQuiz = useCallback(
    async (sectionId?: string) => {
      if (!scopeId || !ai.activeProvider) return
      setGenerating(true)
      try {
        const targetSectionId = sectionId && sectionId !== 'auto' ? sectionId : undefined
        const ctx = await retrieveQuizContext({
          documentId: scopeId,
          sectionId: targetSectionId,
          maxChunks: 6,
        })
        const data = await generateQuiz(
          { document_id: scopeId, section_title: ctx.sectionTitle, chunks: ctx.chunks },
          { provider: ai.activeProvider, providerKind: ai.activeProvider.kind, strategy: 'balanced' },
        )
        if (!data) throw new Error('No quiz returned')
        const q: Quiz = {
          id: genId(),
          document_id: scopeId,
          section_id: targetSectionId,
          title: data.title || (ctx.sectionTitle ? `${ctx.sectionTitle} Quiz` : 'Chapter 1 Quiz'),
          kind: 'chapter',
          difficulty: data.difficulty ?? 'auto',
          created_at: timestamp(),
          questions: data.questions.map((item, i) => ({
            id: genId(),
            quiz_id: '',
            concept_id: undefined,
            question: item.question,
            options: item.options,
            correct_idx: item.correct_idx,
            explanation: item.explanation,
            order_index: i,
          })),
        }
        await persistQuiz(q)
        setQuiz(q)
        setAnswers(new Map())
        setSubmitted(false)
        setLastAttempt(null)
      } catch (e) {
        console.error(e)
        alert(`Could not generate quiz: ${e instanceof Error ? e.message : 'AI error'}`)
      } finally {
        setGenerating(false)
      }
    },
    [scopeId, ai.activeProvider],
  )

  const submit = async () => {
    if (!quiz) return
    const correct = quiz.questions.reduce((acc, qf) => {
      return acc + (answers.get(qf.id) === qf.correct_idx ? 1 : 0)
    }, 0)
    const score = quiz.questions.length ? correct / quiz.questions.length : 0
    await recordQuizAnswer(quiz.document_id, quiz.id, quiz.questions
      .filter((qf) => answers.has(qf.id))
      .map((qf) => ({ q: qf, chosen: answers.get(qf.id)! })))
    setSubmitted(true)
    setLastAttempt({ id: genId(), quiz_id: quiz.id, score, total: quiz.questions.length, correct, completed_at: timestamp() })
  }

  if (!ai.activeProvider) {
    return (
      <div className="flex-1 px-6 pt-20 text-center">
        <Target size={24} className="mx-auto text-slate-300" />
        <p className="mt-3 text-sm text-slate-500">Add an AI provider in Settings to generate quizzes.</p>
        <Button className="mt-4" variant="secondary" onClick={() => setRoute({ name: 'settings' })}>
          Open Settings
        </Button>
      </div>
    )
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Quizzes"
        subtitle={scopeId ? 'Test your understanding' : 'Open a document to take quizzes'}
        actions={
          <div className="flex items-center gap-2">
            {sections.length > 0 && (
              <select
                value={selectedSectionId}
                onChange={(e) => setSelectedSectionId(e.target.value)}
                disabled={generating}
                className="h-8 max-w-[210px] truncate rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 shadow-2xs focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
                title="Select chapter for quiz"
              >
                <option value="auto">Chapter 1 (Default)</option>
                {sections.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            )}
            <Button
              onClick={() => startQuiz(selectedSectionId !== 'auto' ? selectedSectionId : undefined)}
              disabled={generating || !scopeId}
            >
              {generating ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
              {generating ? 'Generating…' : sections.length > 0 ? 'Start quiz' : 'New quiz (Chapter 1)'}
            </Button>
          </div>
        }
      />

      <div className="px-6 pb-12">
        {quiz && !submitted && (
          <QuizPlayer
            quiz={quiz}
            answers={answers}
            setAnswers={setAnswers}
            onSubmit={submit}
            onCancel={() => setQuiz(null)}
          />
        )}

        {quiz && submitted && lastAttempt && (
          <QuizResults
            quiz={quiz}
            answers={answers}
            attempt={lastAttempt}
            onRetry={() => {
              setAnswers(new Map())
              setSubmitted(false)
            }}
            onNew={() => setQuiz(null)}
          />
        )}

        {!quiz && (
          <div className="mt-8 space-y-3">
            <h2 className="text-sm font-semibold">Recent quizzes</h2>
            {pastQuizzes.length === 0 && (
              <Card>
                <CardBody className="py-8 text-center text-sm text-slate-400">
                  You haven't taken any quizzes yet. Generate one to check your understanding.
                </CardBody>
              </Card>
            )}
            {pastQuizzes.map((pq) => (
              <Card key={pq.id}>
                <CardBody className="flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{pq.title}</div>
                    <div className="text-[11px] capitalize text-slate-400">
                      {pq.kind} · {pq.difficulty} · {pq.q} questions
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {pq.quiz_attempt && (
                      <Badge tone={pq.quiz_attempt >= 0.7 ? 'green' : pq.quiz_attempt >= 0.4 ? 'amber' : 'rose'}>
                        {Math.round(pq.quiz_attempt * 100)}%
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={loadingPastQuizId === pq.id}
                      onClick={() => void handleTakeAgain(pq)}
                      className="min-w-[88px]"
                    >
                      {loadingPastQuizId === pq.id ? (
                        <span className="flex items-center gap-1.5">
                          <Loader2 size={12} className="animate-spin" />
                          <span>Loading…</span>
                        </span>
                      ) : (
                        'Take again'
                      )}
                    </Button>
                  </div>
                </CardBody>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function QuizPlayer({
  quiz,
  answers,
  setAnswers,
  onSubmit,
  onCancel,
}: {
  quiz: Quiz
  answers: Map<string, number>
  setAnswers: (cb: (prev: Map<string, number>) => Map<string, number>) => void
  onSubmit: () => void
  onCancel?: () => void
}) {
  return (
    <Card>
      <CardHeader className="border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <CardTitle>{quiz.title}</CardTitle>
          <div className="flex items-center gap-2">
            <Badge tone="sky">{quiz.difficulty}</Badge>
            {onCancel && (
              <Button variant="ghost" size="sm" onClick={onCancel} className="text-slate-400 hover:text-slate-600">
                Cancel
              </Button>
            )}
          </div>
        </div>
      </CardHeader>
      <CardBody className="space-y-6">
        {quiz.questions.map((q, qi) => (
          <QuestionBlock key={q.id} q={q} qi={qi} answers={answers} setAnswers={setAnswers} />
        ))}
        <div className="flex items-center justify-between pt-2">
          {onCancel ? (
            <Button variant="ghost" onClick={onCancel}>
              Exit quiz
            </Button>
          ) : <div />}
          <Button onClick={onSubmit} disabled={answers.size < quiz.questions.length}>
            Submit quiz
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}

function QuestionBlock({
  q,
  qi,
  answers,
  setAnswers,
}: {
  q: QuizQuestion
  qi: number
  answers: Map<string, number>
  setAnswers: (cb: (prev: Map<string, number>) => Map<string, number>) => void
}) {
  const chosen = answers.get(q.id)
  const options = parseOptions(q.options)
  // Feedback appears the moment an option is picked and updates if the reader
  // changes their mind, so there is never a silent wrong answer.
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === q.correct_idx

  return (
    <div>
      <div className="mb-2 flex items-start gap-2">
        <span
          className={clsx(
            'flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-semibold',
            answered
              ? isCorrect
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
              : 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
          )}
        >
          {qi + 1}
        </span>
        <p className="text-[14px] font-medium leading-snug">{q.question}</p>
        {answered && (
          <span className="ml-auto flex shrink-0 items-center gap-1 text-[11px] font-medium">
            {isCorrect ? (
              <>
                <CheckCircle2 size={13} className="text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Correct</span>
              </>
            ) : (
              <>
                <XCircle size={13} className="text-rose-500" />
                <span className="text-rose-600 dark:text-rose-400">Incorrect</span>
              </>
            )}
          </span>
        )}
      </div>
      <div className="ml-7 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((opt, oi) => {
          const isChosen = chosen === oi
          const isAnswer = oi === q.correct_idx
          return (
            <button
              key={oi}
              onClick={() => setAnswers((prev) => new Map(prev).set(q.id, oi))}
              className={clsx(
                'flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors',
                answered && isAnswer && 'border-emerald-500 bg-emerald-50/80 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-200',
                answered && isChosen && !isAnswer && 'border-rose-500 bg-rose-50/80 text-rose-950 dark:bg-rose-500/15 dark:text-rose-200',
                answered && !isChosen && !isAnswer && 'border-slate-200 opacity-60 hover:opacity-100 dark:border-slate-700',
                !answered && 'border-slate-200 hover:border-sky-300 hover:bg-sky-50/30 dark:border-slate-700 dark:hover:bg-slate-800',
              )}
            >
              <span
                className={clsx(
                  'font-mono text-[10px]',
                  answered && isAnswer ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400',
                )}
              >
                {String.fromCharCode(65 + oi)}
              </span>
              <span>{opt}</span>
              {answered && isAnswer && <CheckCircle2 size={13} className="ml-auto shrink-0 text-emerald-500" />}
              {answered && isChosen && !isAnswer && <XCircle size={13} className="ml-auto shrink-0 text-rose-500" />}
            </button>
          )
        })}
      </div>
      {answered && (
        <div
          className={clsx(
            'ml-7 mt-2 rounded-md border-l-2 px-3 py-2 text-[12px] leading-relaxed',
            isCorrect
              ? 'border-emerald-500 bg-emerald-500/5 text-slate-700 dark:text-slate-300'
              : 'border-amber-500 bg-amber-500/5 text-slate-700 dark:text-slate-300',
          )}
        >
          {q.explanation ? (
            <span>{q.explanation}</span>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">
              The correct answer is {String.fromCharCode(65 + q.correct_idx)}.
            </span>
          )}
          {!isCorrect && (
            <span className="mt-1 block text-slate-500 dark:text-slate-400">
              The correct answer is {String.fromCharCode(65 + q.correct_idx)} — {options[q.correct_idx]}.
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function QuizResults({
  quiz,
  answers,
  attempt,
  onRetry,
  onNew,
}: {
  quiz: Quiz
  answers: Map<string, number>
  attempt: QuizAttempt
  onRetry: () => void
  onNew: () => void
}) {
  const pct = Math.round(attempt.score * 100)
  return (
    <Card>
      <CardHeader className="border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <CardTitle>Results — {quiz.title}</CardTitle>
          <Badge tone={pct >= 70 ? 'green' : pct >= 40 ? 'amber' : 'rose'}>{pct}%</Badge>
        </div>
      </CardHeader>
      <CardBody className="space-y-5">
        <div className="flex items-center gap-4">
          <ScoreBar value={attempt.score} className="flex-1" />
          <span className="text-sm font-semibold">
            {attempt.correct}/{attempt.total}
          </span>
        </div>

        <div className="space-y-3">
          {quiz.questions.map((q) => {
            const chosen = answers.get(q.id)
            const ok = chosen === q.correct_idx
            const options = parseOptions(q.options)
            const chosenText = chosen !== undefined && options[chosen] ? options[chosen] : '—'
            const correctText = options[q.correct_idx] ?? '—'
            return (
              <div key={q.id} className={clsx('rounded-lg border p-3', ok ? 'border-emerald-200 dark:border-emerald-800' : 'border-rose-200 dark:border-rose-800')}>
                <div className="flex items-start gap-2">
                  {ok ? (
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle size={15} className="mt-0.5 shrink-0 text-rose-500" />
                  )}
                  <div>
                    <p className="text-[13px] font-medium">{q.question}</p>
                    <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">
                      {ok ? (
                        <>Correct · {correctText}</>
                      ) : (
                        <>
                          <span className="text-rose-500">You chose: {chosenText}</span>
                          {'  '}· Correct answer: <span className="text-emerald-600 dark:text-emerald-400">{correctText}</span>
                        </>
                      )}
                    </p>
                    {q.explanation && <p className="mt-1 text-[12px] text-slate-400">{q.explanation}</p>}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onNew}>
            Done
          </Button>
          <Button variant="secondary" onClick={onRetry}>
            Retry
          </Button>
        </div>
      </CardBody>
    </Card>
  )
}

function parseOptions(options: unknown): string[] {
  if (Array.isArray(options)) return options.map(String)
  if (typeof options === 'string') {
    try {
      const parsed = JSON.parse(options)
      if (Array.isArray(parsed)) return parsed.map(String)
    } catch {
      return options.split('\n').map((s) => s.trim()).filter(Boolean)
    }
  }
  return []
}