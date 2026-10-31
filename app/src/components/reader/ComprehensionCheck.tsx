// Comprehension check (spec §14-15): lightweight 3-question interruption
// after a configurable threshold of meaningful page engagement.

import { useEffect, useState } from 'react'
import type { Quiz, QuizQuestion } from '../../types'
import { clsx } from 'clsx'
import { AlertCircle, CheckCircle2, XCircle, X, Sparkles } from 'lucide-react'
import { Button } from '../ui/button'
import { recordQuizAnswer } from '../../lib/learning'

interface ComprehensionCheckProps {
  questionData: Quiz | null
  onDismiss: () => void
  onPostpone: () => void
  onAnswered: () => void
  pageNumber: number
  documentId: string
}

interface Answer {
  q: QuizQuestion
  chosen: number
}

export function ComprehensionCheck({
  questionData,
  onDismiss,
  onPostpone,
  onAnswered,
  pageNumber,
  documentId,
}: ComprehensionCheckProps) {
  const [answers, setAnswers] = useState<Answer[]>([])
  const [submitted, setSubmitted] = useState(false)
  // The question being shown is tracked explicitly. Deriving it from
  // answers.length would advance the moment an answer is recorded, so the
  // feedback would be shown against the following question.
  const [index, setIndex] = useState(0)
  // Set once the current question has been answered, so feedback can be shown
  // before moving on instead of silently advancing to the next question.
  const [revealed, setRevealed] = useState(false)

  const questions = questionData?.questions ?? []
  const qIdx = index

  if (!questionData || questions.length === 0) return null

  if (submitted) {
    const correct = answers.filter((a) => a.chosen === a.q.correct_idx).length
    const pct = questions.length ? correct / questions.length : 0
    const weak = answers
      .filter((a) => a.chosen !== a.q.correct_idx)
      .map((a) => a.q)

    return (
      <Modal onClose={onDismiss}>
        <div className="mb-4 flex items-center gap-2">
          {pct >= 0.67 ? (
            <CheckCircle2 size={18} className="text-emerald-500" />
          ) : (
            <AlertCircle size={18} className="text-amber-500" />
          )}
          <h3 className="text-sm font-semibold">Recall score — {Math.round(pct * 100)}%</h3>
        </div>

        <div className="space-y-3">
          {questions.map((q, i) => {
            const ans = answers[i]
            const ok = ans?.chosen === q.correct_idx
            return (
              <div key={q.id} className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13px] font-medium">{q.question}</p>
                  {ok ? (
                    <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle size={14} className="shrink-0 text-rose-500" />
                  )}
                </div>
                <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400">
                  {ok ? 'Correct.' : `Correct answer: ${q.options[q.correct_idx]}`}
                </p>
                {q.explanation && <p className="mt-1 text-[12px] text-slate-400">{q.explanation}</p>}
              </div>
            )
          })}
        </div>

        {weak.length > 0 && (
          <div className="mt-3 rounded-lg bg-amber-500/10 p-3 text-[12px] text-amber-600 dark:text-amber-400">
            <div className="font-medium">Concepts to revisit from earlier pages:</div>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {weak.map((w) => (
                <li key={w.id}>{w.concept_id ? 'Concept from earlier pages' : 'Key idea'}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={onDismiss}>
            Continue reading
          </Button>
        </div>
      </Modal>
    )
  }

  const q = questions[qIdx]
  if (qIdx >= questions.length) return null

  const chosen = answers[qIdx]?.chosen
  const answered = chosen !== undefined
  const isCorrect = answered && chosen === q.correct_idx
  const isLast = qIdx === questions.length - 1

  return (
    <Modal onClose={onPostpone}>
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
          <Sparkles size={13} className="shrink-0" />
          <span>Recall Warm-Up · {qIdx + 1} of {questions.length}</span>
        </div>
        <span className="text-[11px] font-medium text-slate-400">Confidence Booster</span>
      </div>

      {questionData.funny_remark ? (
        <div className="mb-4 rounded-xl border border-amber-200/80 bg-amber-50/80 p-3.5 text-slate-800 shadow-xs dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
          <p className="text-[13.5px] font-medium leading-relaxed italic">
            "{questionData.funny_remark}"
          </p>
          <span className="mt-1.5 block text-[11px] font-normal text-amber-700/80 dark:text-amber-400/80">
            A quick win on the previous pages you already read to boost your momentum!
          </span>
        </div>
      ) : (
        <div className="mb-4">
          <h3 className="mb-1 text-[13px] text-slate-500 dark:text-slate-400">
            Pondering page {pageNumber} so hard smoke is rising?
          </h3>
          <h2 className="text-[15px] font-semibold leading-snug">
            Let's grab a quick confidence booster from the pages you already conquered!
          </h2>
        </div>
      )}

      <p className="mb-3 text-[14px] font-medium">{q.question}</p>
      <div className="space-y-2">
        {q.options.map((opt, i) => {
          const isChosen = chosen === i
          const isAnswer = i === q.correct_idx
          return (
            <button
              key={i}
              onClick={() => {
                // Ignore clicks after answering; the verdict must not flip.
                if (revealed) return
                setAnswers((prev) => {
                  const next = [...prev]
                  next[qIdx] = { q, chosen: i }
                  return next
                })
                setRevealed(true)
              }}
              className={clsx(
                'flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors',
                revealed && isAnswer && 'border-emerald-500 bg-emerald-50/80 text-emerald-950 dark:bg-emerald-500/15 dark:text-emerald-200',
                revealed && isChosen && !isAnswer && 'border-rose-500 bg-rose-50/80 text-rose-950 dark:bg-rose-500/15 dark:text-rose-200',
                revealed && !isChosen && !isAnswer && 'border-slate-200 opacity-60 dark:border-slate-700',
                !revealed && 'border-slate-200 hover:border-sky-300 hover:bg-sky-50/30 dark:border-slate-700 dark:hover:bg-slate-800',
              )}
            >
              <span className="flex items-center gap-2">
                <span
                  className={clsx(
                    'font-mono text-[10px]',
                    revealed && isAnswer ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400',
                  )}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                {opt}
              </span>
              {revealed && isAnswer && <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />}
              {revealed && isChosen && !isAnswer && <XCircle size={14} className="shrink-0 text-rose-500" />}
            </button>
          )
        })}
      </div>

      {revealed && (
        <div
          className={clsx(
            'mt-3 rounded-md border-l-2 px-3 py-2 text-[12.5px] leading-relaxed',
            isCorrect
              ? 'border-emerald-500 bg-emerald-500/5 text-slate-700 dark:text-slate-300'
              : 'border-amber-500 bg-amber-500/5 text-slate-700 dark:text-slate-300',
          )}
        >
          <div className="mb-1 flex items-center gap-1.5 font-semibold">
            {isCorrect ? (
              <>
                <CheckCircle2 size={13} className="text-emerald-500" />
                <span className="text-emerald-600 dark:text-emerald-400">Correct</span>
              </>
            ) : (
              <>
                <XCircle size={13} className="text-rose-500" />
                <span className="text-rose-600 dark:text-rose-400">Not quite</span>
              </>
            )}
          </div>
          {q.explanation && <span>{q.explanation}</span>}
          {!isCorrect && (
            <span className="mt-1 block text-slate-500 dark:text-slate-400">
              The correct answer is {String.fromCharCode(65 + q.correct_idx)} — {q.options[q.correct_idx]}.
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-between">
        {revealed ? (
          <Button
            size="sm"
            className="ml-auto"
            onClick={() => {
              if (isLast) {
                setSubmitted(true)
                onAnswered()
                void recordQuizAnswer(documentId, questionData.id, answers, pageNumber)
              } else {
                setIndex((previous) => previous + 1)
                setRevealed(false)
              }
            }}
          >
            {isLast ? 'See results' : 'Next question'}
          </Button>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={onPostpone}>
              Postpone
            </Button>
            <span className="text-[11px] text-slate-400">Pick an answer to continue</span>
          </>
        )}
      </div>
    </Modal>
  )
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose?: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && onClose) {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 sm:p-6 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) {
          onClose()
        }
      }}
    >
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {onClose && (
          <button
            onClick={onClose}
            className="absolute right-4 top-4 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
            title="Close (Esc)"
            aria-label="Close"
          >
            <X size={15} />
          </button>
        )}
        {children}
      </div>
    </div>
  )
}