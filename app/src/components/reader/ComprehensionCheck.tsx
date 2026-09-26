// Comprehension check (spec §14-15): lightweight 3-question interruption
// after a configurable threshold of meaningful page engagement.

import { useEffect, useState } from 'react'
import type { Quiz, QuizQuestion } from '../../types'
import { clsx } from 'clsx'
import { AlertCircle, CheckCircle2, XCircle, X } from 'lucide-react'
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

  const questions = questionData?.questions ?? []
  const qIdx = answers.length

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
          <h3 className="text-sm font-semibold">Page comprehension — {Math.round(pct * 100)}%</h3>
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
            <div className="font-medium">Concepts to review on this page:</div>
            <ul className="mt-1 list-inside list-disc space-y-0.5">
              {weak.map((w) => (
                <li key={w.id}>{w.concept_id ? 'Concept from this page' : 'Key idea'}</li>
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

  return (
    <Modal onClose={onPostpone}>
      <div className="mb-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Quick check · {qIdx + 1} of {questions.length}
      </div>
      <h3 className="mb-1 text-[13px] text-slate-400 dark:text-slate-300">You've been on this page a while.</h3>
      <h2 className="mb-4 text-[15px] font-semibold leading-snug">Let's make sure the key ideas are sticking.</h2>

      <p className="mb-3 text-[14px] font-medium">{q.question}</p>
      <div className="space-y-2">
        {q.options.map((opt, i) => (
          <button
            key={i}
            onClick={() => {
              setAnswers((prev) => [...prev, { q, chosen: i }])
            }}
            className={clsx(
              'flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-[13px] transition-colors',
              answers[qIdx]?.chosen === i
                ? 'border-sky-500 bg-sky-50/80 text-sky-950 font-medium dark:bg-sky-500/15 dark:text-sky-200'
                : 'border-slate-200 hover:border-sky-300 hover:bg-sky-50/30 dark:border-slate-700 dark:hover:bg-slate-800',
            )}
          >
            <span>{opt}</span>
            <span className="font-mono text-[10px] text-slate-400 text-right w-4">{String.fromCharCode(65 + i)}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onPostpone}>
          Postpone
        </Button>
        <Button
          size="sm"
          disabled={answers.length < questions.length || answers.reduce((a, b) => a + (b.chosen >= 0 ? 1 : 0), 0) < questions.length}
          onClick={() => {
            setSubmitted(true)
            onAnswered()
            void recordQuizAnswer(documentId, questionData.id, answers, pageNumber)
          }}
        >
          See results
        </Button>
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