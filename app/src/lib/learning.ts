// Learning evidence recording + quiz persistence (spec §15-17, §20).
// Updates learner_concept_state confidence from quiz answers.

import { exec, genId, timestamp } from './db'
import type { Quiz, QuizQuestion } from '../types'

export interface AnswerRecord {
  q: QuizQuestion
  chosen: number
}

export async function persistQuiz(quiz: Quiz): Promise<string> {
  await exec(
    'INSERT OR IGNORE INTO quizzes (id, document_id, section_id, title, kind, difficulty, created_at) VALUES (?,?,?,?,?,?,?)',
    [quiz.id, quiz.document_id, quiz.section_id ?? null, quiz.title, quiz.kind, quiz.difficulty, timestamp()],
  )
  for (const q of quiz.questions) {
    await exec(
      'INSERT OR IGNORE INTO quiz_questions (id, quiz_id, concept_id, question, options, correct_idx, explanation, order_index) VALUES (?,?,?,?,?,?,?,?)',
      [q.id, quiz.id, q.concept_id ?? null, q.question, JSON.stringify(q.options), q.correct_idx, q.explanation ?? null, q.order_index],
    )
  }
  return quiz.id
}

export async function recordQuizAnswer(
  documentId: string,
  quizId: string,
  answers: AnswerRecord[],
  pageNumber?: number,
): Promise<void> {
  const correct = answers.filter((a) => a.chosen === a.q.correct_idx).length
  const total = answers.length
  const score = total ? correct / total : 0

  const attemptId = genId()
  await exec(
    'INSERT INTO quiz_attempts (id, quiz_id, document_id, score, total, correct, answers_json, completed_at) VALUES (?,?,?,?,?,?,?,?)',
    [
      attemptId,
      quizId,
      documentId,
      score,
      total,
      correct,
      JSON.stringify(answers.map((a) => ({ qid: a.q.id, chosen: a.chosen, correct: a.q.correct_idx === a.chosen }))),
      timestamp(),
    ],
  )

  // Record per-question evidence + update learner state.
  for (const a of answers) {
    const ok = a.chosen === a.q.correct_idx
    await exec(
      'INSERT INTO learning_evidence (id, document_id, quiz_id, question_id, concept_id, kind, value, detail, created_at) VALUES (?,?,?,?,?,?,?,?,?)',
      [
        genId(),
        documentId,
        quizId,
        a.q.id,
        a.q.concept_id ?? null,
        'quiz_answer',
        ok ? 1 : 0,
        JSON.stringify({ chosen: a.chosen, correct: a.q.correct_idx, page: pageNumber ?? null }),
        timestamp(),
      ],
    )
    if (a.q.concept_id) {
      await bumpConcept(a.q.concept_id, ok)
    }
  }
}

export async function bumpConcept(conceptId: string, correct: boolean): Promise<void> {
  const { queryOne } = await importsHolder()
  const cur = await queryOne<{
    quiz_correct: number
    quiz_total: number
    times_missed: number
  }>('SELECT quiz_correct, quiz_total, times_missed FROM learner_concept_state WHERE concept_id = ?1', [conceptId])

  const qc = (cur?.quiz_correct ?? 0) + (correct ? 1 : 0)
  const qt = (cur?.quiz_total ?? 0) + 1
  const tm = (cur?.times_missed ?? 0) + (correct ? 0 : 1)
  const confidence = qt ? qc / qt : 0.5

  await exec(
    `INSERT INTO learner_concept_state (concept_id, confidence, quiz_correct, quiz_total, times_missed, times_asked, explanations)
     VALUES (?,?,?,?,?,0,0)
     ON CONFLICT(concept_id) DO UPDATE SET
       confidence = excluded.confidence,
       quiz_correct = excluded.quiz_correct,
       quiz_total = excluded.quiz_total,
       times_missed = excluded.times_missed`,
    [conceptId, confidence, qc, qt, tm],
  )
}

export async function recordQuestionAsked(
  documentId?: string,
  pageNumber?: number,
  text?: string,
  conceptId?: string,
): Promise<string> {
  const id = genId()
  await exec(
    'INSERT INTO questions (id, document_id, page_number, user_text, created_at) VALUES (?,?,?,?,?)',
    [id, documentId ?? null, pageNumber ?? null, text ?? '', timestamp()],
  )
  if (conceptId) {
    await exec(
      `INSERT INTO learner_concept_state (concept_id, confidence, times_asked) VALUES (?,0.5,1)
       ON CONFLICT(concept_id) DO UPDATE SET times_asked = times_asked + 1`,
      [conceptId],
    )
  }
  return id
}

async function importsHolder() {
  return import('./db')
}

export async function getQuizAttempts(quizId: string): Promise<
  { id: string; score: number; total: number; correct: number; completed_at: string }[]
> {
  const { queryAll } = await import('./db')
  return queryAll('SELECT * FROM quiz_attempts WHERE quiz_id = ?1 ORDER BY completed_at DESC', [quizId])
}

export async function closeStudySession(sessionId: string): Promise<void> {
  const { exec, timestamp } = await import('./db')
  await exec('UPDATE study_sessions SET ended_at = ?1 WHERE id = ?2', [timestamp(), sessionId])
}