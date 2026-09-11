// Typed schemas + validation for AI outputs (spec §36).
// Never let raw AI output control application state.

export interface Schema {
  name: string
  description: string
  jsonSchema(): Record<string, unknown>
}

export interface ValidatedJson {
  valid: boolean
  errors: string[]
}

function isObject(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

// ── Concept extraction ─────────────────────────────────────────
export interface QuizSchemaItem {
  question: string
  options: string[]
  correct_idx: number
  explanation?: string
  concept?: string
}

export interface QuizSchema {
  title: string
  difficulty: string
  questions: QuizSchemaItem[]
}

export const QUIZ_SCHEMA: Schema = {
  name: 'quiz',
  description: 'Multiple-choice quiz generated from a document section.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      title: { type: 'string' },
      difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 5 },
            correct_idx: { type: 'integer', minimum: 0 },
            explanation: { type: 'string' },
            concept: { type: 'string' },
          },
          required: ['question', 'options', 'correct_idx'],
        },
        minItems: 1,
      },
    },
    required: ['title', 'difficulty', 'questions'],
  }),
}

export function validateQuiz(input: unknown): ValidatedJson & { data?: QuizSchema } {
  if (!isObject(input)) return { valid: false, errors: ['Expected object'] }
  const q = input as Record<string, unknown>
  if (!Array.isArray(q.questions)) return { valid: false, errors: ['questions must be array'] }
  const errors: string[] = []
  const questions: QuizSchemaItem[] = []
  for (const raw of q.questions) {
    if (!isObject(raw)) {
      errors.push('question item not object')
      continue
    }
    const opts = raw.options
    const qText = raw.question
    const cIdx = raw.correct_idx
    if (typeof qText !== 'string' || qText.length < 5) errors.push(`Bad question text: ${String(qText).slice(0, 40)}`)
    if (!Array.isArray(opts) || opts.length < 2) errors.push(`Bad options`)
    if (typeof cIdx !== 'number' || !Array.isArray(opts) || cIdx < 0 || cIdx >= (opts as unknown[]).length) {
      errors.push(`correct_idx out of range`)
      continue
    }
    const strings = (opts as unknown[]).filter((o) => typeof o === 'string') as string[]
    questions.push({
      question: String(qText),
      options: strings,
      correct_idx: cIdx,
      explanation: typeof raw.explanation === 'string' ? raw.explanation : undefined,
      concept: typeof raw.concept === 'string' ? raw.concept : undefined,
    })
  }
  if (questions.length === 0 && errors.length === 0) {
    errors.push('No questions generated')
  }
  return {
    valid: errors.length === 0 && questions.length > 0,
    errors,
    data:
      questions.length > 0
        ? {
            title: typeof q.title === 'string' ? q.title : 'Quiz',
            difficulty: typeof q.difficulty === 'string' ? q.difficulty : 'auto',
            questions,
          }
        : undefined,
  }
}

// ── Concept extraction from a section ──────────────────────────
export interface ConceptExtractItem {
  name: string
  definition?: string
  level: number
  importance: number
  children?: string[]
}

export interface ConceptExtract {
  concepts: ConceptExtractItem[]
}

export function validateConceptExtract(input: unknown): ValidatedJson & { data?: ConceptExtract } {
  if (!isObject(input)) return { valid: false, errors: ['Expected object'] }
  const raw = input as Record<string, unknown>
  if (!Array.isArray(raw.concepts)) return { valid: false, errors: ['concepts must be array'] }
  const errors: string[] = []
  const concepts: ConceptExtractItem[] = []
  for (const c of raw.concepts) {
    if (!isObject(c)) {
      errors.push('concept not object')
      continue
    }
    if (typeof c.name !== 'string' || !c.name.trim()) {
      errors.push('concept missing name')
      continue
    }
    concepts.push({
      name: String(c.name).trim().slice(0, 120),
      definition: typeof c.definition === 'string' ? c.definition.slice(0, 800) : undefined,
      level: typeof c.level === 'number' ? Math.min(5, Math.max(0, Math.floor(c.level))) : 3,
      importance: typeof c.importance === 'number' ? Math.min(1, Math.max(0, c.importance)) : 0.5,
      children: Array.isArray(c.children)
        ? (c.children as unknown[]).filter((x) => typeof x === 'string').map(String).slice(0, 12)
        : undefined,
    })
  }
  return {
    valid: errors.length === 0 && concepts.length > 0,
    errors,
    data: concepts.length > 0 ? { concepts } : undefined,
  }
}

// ── Chat / explanation (free-form; no strict schema) ───────────
export function sanitizeChatOutput(text: string): string {
  return typeof text === 'string' ? text.trim().slice(0, 20000) : ''
}

export function extractJsonBlock(text: string): unknown {
  const candidates = [
    /```json\s*([\s\S]*?)```/, // fenced json
    /```\s*([\s\S]*?)```/, // fenced generic
  ]
  for (const re of candidates) {
    const m = text.match(re)
    if (m) {
      try {
        return JSON.parse(m[1].trim())
      } catch {
        continue
      }
    }
  }
  // Loose: find first { ... } block.
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      return JSON.parse(text.slice(start, end + 1))
    } catch {
      /* noop */
    }
  }
  return null
}