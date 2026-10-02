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

// ── Chapter & Subtopic Detection ──────────────────────────────
export interface DetectedSubtopicItem {
  title: string
  start_page?: number
  explanation: string
  key_points?: string[]
}

export interface DetectedChapterItem {
  chapter_number?: string | number
  title: string
  start_page?: number
  end_page?: number
  subtopics: DetectedSubtopicItem[]
}

export interface ChapterDetectSchema {
  chapters: DetectedChapterItem[]
}

export const CHAPTER_DETECT_SCHEMA: Schema = {
  name: 'chapter_detect',
  description: 'Chapters, subtopics, and explanations detected by AI from document content.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      chapters: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            chapter_number: { type: ['string', 'number'] },
            title: { type: 'string' },
            start_page: { type: 'integer' },
            end_page: { type: 'integer' },
            subtopics: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  start_page: { type: 'integer' },
                  explanation: { type: 'string' },
                  key_points: { type: 'array', items: { type: 'string' } },
                },
                required: ['title'],
              },
            },
          },
          required: ['title'],
        },
      },
    },
    required: ['chapters'],
  }),
}

export function validateChapterDetect(input: unknown): ValidatedJson & { data?: ChapterDetectSchema } {
  if (!isObject(input)) return { valid: false, errors: ['Expected object'] }
  const rawObj = input as Record<string, unknown>
  const rawChapters = Array.isArray(rawObj.chapters)
    ? rawObj.chapters
    : Array.isArray(input)
      ? (input as unknown[])
      : null

  if (!rawChapters || !Array.isArray(rawChapters)) {
    return { valid: false, errors: ['chapters must be an array'] }
  }

  const errors: string[] = []
  const chapters: DetectedChapterItem[] = []

  for (let i = 0; i < rawChapters.length; i++) {
    const raw = rawChapters[i]
    if (!isObject(raw)) {
      errors.push(`Chapter ${i + 1} is not an object`)
      continue
    }

    const title = typeof raw.title === 'string' ? raw.title.trim() : ''
    if (!title) {
      errors.push(`Chapter ${i + 1} missing title`)
      continue
    }

    const subtopics: DetectedSubtopicItem[] = []
    if (Array.isArray(raw.subtopics)) {
      for (const s of raw.subtopics) {
        if (!isObject(s)) continue
        const subTitle = typeof s.title === 'string' ? s.title.trim() : ''
        if (!subTitle) continue

        const explanation =
          typeof s.explanation === 'string' && s.explanation.trim()
            ? s.explanation.trim()
            : typeof s.summary === 'string' && s.summary.trim()
              ? s.summary.trim()
              : `Key topic covering ${subTitle} within ${title}.`

        const keyPoints: string[] = []
        if (Array.isArray(s.key_points)) {
          for (const kp of s.key_points) {
            if (typeof kp === 'string' && kp.trim()) keyPoints.push(kp.trim())
          }
        }

        subtopics.push({
          title: subTitle,
          start_page: typeof s.start_page === 'number' ? s.start_page : undefined,
          explanation,
          key_points: keyPoints.length > 0 ? keyPoints : undefined,
        })
      }
    }

    chapters.push({
      chapter_number:
        typeof raw.chapter_number === 'string' || typeof raw.chapter_number === 'number'
          ? raw.chapter_number
          : i + 1,
      title,
      start_page: typeof raw.start_page === 'number' ? raw.start_page : undefined,
      end_page: typeof raw.end_page === 'number' ? raw.end_page : undefined,
      subtopics,
    })
  }

  return {
    valid: chapters.length > 0,
    errors,
    data: chapters.length > 0 ? { chapters } : undefined,
  }
}

// ── Chat / explanation (free-form; no strict schema) ───────────
export function sanitizeChatOutput(text: string, options?: { isFollowUp?: boolean }): string {
  if (typeof text !== 'string') return ''
  let cleaned = text.trim()

  // Always strip robotic self-identifying prefixes like "Hi, I am Deniz..." or "Hello! I'm Deniz, your AI tutor..."
  cleaned = cleaned.replace(
    /^(?:(?:Hello|Hi|Hey|Greetings|Welcome back)[!,\s]*(?:there)?[!,\s]*)?(?:I['’]m|I am)\s+Deniz(?:,?\s*(?:an?|your)\s+(?:[\w-]+\s+)*(?:tutor|assistant|guide|companion))?[.!,\s\n-]*/i,
    '',
  )

  if (options?.isFollowUp) {
    // On follow-up responses, also strip standalone greetings and pleasantry filler
    cleaned = cleaned.replace(
      /^(?:Hello|Hi|Hey|Greetings|Welcome back)[!,\s]*(?:there)?[!.,\s\n-]+/i,
      '',
    )
    cleaned = cleaned.replace(
      /^(?:(?:Sure|Certainly|Of course)[!,\s]*(?:I(?:'d| would| can) be happy to help(?: with that)?)?[!.,\s\n-]+|Great question[!.,\s\n-]+)/i,
      '',
    )
  }

  // Clean up any remaining leading punctuation like stray commas, colons, or dashes
  cleaned = cleaned.replace(/^[,:;\s-]+/, '')
  if (cleaned.length > 0 && /^[a-z]/.test(cleaned)) {
    cleaned = cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
  }

  const result = cleaned || text.trim()
  return result.slice(0, 20000)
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

export interface NoteGenOutput {
  title: string
  content: string
  tags?: string[]
  key_takeaway?: string
}

export function validateNoteGen(input: unknown, rawTextFallback?: string): { valid: boolean; data: NoteGenOutput } {
  if (isObject(input) && typeof input.title === 'string' && typeof input.content === 'string') {
    const title = input.title.trim()
    const content = input.content.trim()
    const tags = Array.isArray(input.tags)
      ? (input.tags.filter((t): t is string => typeof t === 'string' && !!t.trim()))
      : undefined
    const key_takeaway = typeof input.key_takeaway === 'string' ? input.key_takeaway.trim() : undefined
    if (title && content) {
      return { valid: true, data: { title, content, tags, key_takeaway } }
    }
  }

  // Fallback for markdown-formatted response:
  const text = rawTextFallback || (typeof input === 'string' ? input : '')
  if (text.trim()) {
    const lines = text.trim().split('\n')
    let title = 'Study Note'
    let content = text.trim()
    const firstLine = lines[0].trim()
    const headingMatch = firstLine.match(/^#+\s*(.+)$/) || firstLine.match(/^\*\*(.+?)\*\*$/)
    if (headingMatch && headingMatch[1].trim()) {
      title = headingMatch[1].trim()
      content = lines.slice(1).join('\n').trim() || title
    }
    return {
      valid: true,
      data: {
        title,
        content,
      },
    }
  }

  return {
    valid: false,
    data: { title: 'Untitled Note', content: 'No note content generated.' },
  }
}

export function validateNotebookCompile(input: unknown): {
  valid: boolean
  data?: {
    title: string
    subtitle?: string
    key_themes?: string[]
    chapters: {
      title: string
      summary?: string
      sections: {
        title: string
        content: string
        takeaway?: string
        source_pages?: number[]
      }[]
    }[]
  }
} {
  if (!isObject(input)) return { valid: false }
  const title = typeof input.title === 'string' ? input.title.trim() : 'Study Notebook'
  const subtitle = typeof input.subtitle === 'string' ? input.subtitle.trim() : undefined
  const key_themes = Array.isArray(input.key_themes)
    ? input.key_themes.filter((t): t is string => typeof t === 'string' && !!t.trim())
    : undefined

  const rawChapters = Array.isArray(input.chapters) ? input.chapters : []
  const chapters: {
    title: string
    summary?: string
    sections: {
      title: string
      content: string
      takeaway?: string
      source_pages?: number[]
    }[]
  }[] = []

  for (const rc of rawChapters) {
    if (!isObject(rc)) continue
    const chTitle = typeof rc.title === 'string' ? rc.title.trim() : 'Chapter'
    const chSummary = typeof rc.summary === 'string' ? rc.summary.trim() : undefined
    const rawSections = Array.isArray(rc.sections) ? rc.sections : []
    const sections: {
      title: string
      content: string
      takeaway?: string
      source_pages?: number[]
    }[] = []

    for (const rs of rawSections) {
      if (!isObject(rs)) continue
      const sTitle = typeof rs.title === 'string' ? rs.title.trim() : 'Topic'
      const sContent = typeof rs.content === 'string' ? rs.content.trim() : ''
      const sTakeaway = typeof rs.takeaway === 'string' ? rs.takeaway.trim() : undefined
      const source_pages = Array.isArray(rs.source_pages)
        ? rs.source_pages.filter((p): p is number => typeof p === 'number')
        : undefined

      if (sContent) {
        sections.push({ title: sTitle, content: sContent, takeaway: sTakeaway, source_pages })
      }
    }

    if (sections.length > 0) {
      chapters.push({ title: chTitle, summary: chSummary, sections })
    }
  }

  return {
    valid: chapters.length > 0,
    data: chapters.length > 0 ? { title, subtitle, key_themes, chapters } : undefined,
  }
}