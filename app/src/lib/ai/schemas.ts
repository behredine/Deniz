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
  funny_remark?: string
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
  const funnyRemarkRaw =
    typeof q.funny_remark === 'string'
      ? q.funny_remark
      : typeof q.funny_teaser === 'string'
        ? q.funny_teaser
        : typeof q.teaser === 'string'
          ? q.teaser
          : typeof q.remark === 'string'
            ? q.remark
            : undefined

  return {
    valid: errors.length === 0 && questions.length > 0,
    errors,
    data:
      questions.length > 0
        ? {
            title: typeof q.title === 'string' ? q.title : 'Quiz',
            difficulty: typeof q.difficulty === 'string' ? q.difficulty : 'auto',
            funny_remark: funnyRemarkRaw?.trim() || undefined,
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

export const COMPREHENSION_SCHEMA: Schema = {
  name: 'comprehension',
  description: 'Short active recall check testing concepts from preceding pages with a humorous remark.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      title: { type: 'string' },
      difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
      funny_remark: {
        type: 'string',
        description:
          'A witty, lighthearted, humorous 1-2 sentence remark teasing the reader for zoning out or staring intensely at the current page, and playfully inviting them to score some confidence-boosting easy points on concepts from the earlier pages.',
      },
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
    required: ['title', 'questions'],
  }),
}

export const CONCEPT_EXTRACT_SCHEMA: Schema = {
  name: 'concept_extract',
  description: 'Hierarchical concept list extracted from an excerpt.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      concepts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            definition: { type: 'string' },
            level: { type: 'integer', minimum: 0, maximum: 3 },
            importance: { type: 'number', minimum: 0, maximum: 1 },
            children: { type: 'array', items: { type: 'string' } },
          },
          required: ['name', 'level', 'importance'],
        },
        minItems: 1,
      },
    },
    required: ['concepts'],
  }),
}

export const NOTE_GEN_SCHEMA: Schema = {
  name: 'note_gen',
  description: 'A study note distilled from a document excerpt.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      title: { type: 'string' },
      content: { type: 'string' },
      tags: { type: 'array', items: { type: 'string' } },
      key_takeaway: { type: 'string' },
    },
    required: ['title', 'content'],
  }),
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

function unwrapJsonValue(value: unknown, depth = 0): unknown {
  if (typeof value !== 'string' || depth > 3) return value
  const trimmed = value.trim()
  if (!trimmed) return value
  const first = trimmed[0]
  if (first !== '{' && first !== '[' && first !== '"') return value
  try {
    return unwrapJsonValue(JSON.parse(trimmed), depth + 1)
  } catch {
    return value
  }
}

export function tryRepairTruncatedJson(raw: string): unknown {
  const trimmed = raw.trim()
  if (!trimmed) return null

  // Strip opening markdown code fence if present
  let s = trimmed.replace(/^```(?:json)?\s*/i, '').trim()
  if (s.endsWith('```')) {
    s = s.slice(0, -3).trim()
  }

  const start = s.indexOf('{')
  if (start < 0) return null
  s = s.slice(start)

  // Try standard parse first
  try {
    return unwrapJsonValue(JSON.parse(s))
  } catch {
    /* continue to repair */
  }

  // Attempt to close unclosed strings and braces/brackets
  let inString = false
  let escaped = false
  const stack: ('{' | '[')[] = []

  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inString) {
      if (escaped) {
        escaped = false
      } else if (ch === '\\') {
        escaped = true
      } else if (ch === '"') {
        inString = false
      }
    } else {
      if (ch === '"') {
        inString = true
      } else if (ch === '{') {
        stack.push('{')
      } else if (ch === '[') {
        stack.push('[')
      } else if (ch === '}') {
        if (stack.length && stack[stack.length - 1] === '{') stack.pop()
      } else if (ch === ']') {
        if (stack.length && stack[stack.length - 1] === '[') stack.pop()
      }
    }
  }

  let repaired = s
  if (inString) {
    repaired += '"'
  }
  while (stack.length > 0) {
    const top = stack.pop()
    repaired += top === '{' ? '}' : ']'
  }

  try {
    return unwrapJsonValue(JSON.parse(repaired))
  } catch {
    // If still failing, try trimming trailing incomplete key/value like `,"key": ` or `,"key"`
    const cleaned = repaired.replace(/,\s*"[^"]*"\s*:\s*$/, '').replace(/,\s*"[^"]*"\s*$/, '')
    try {
      return unwrapJsonValue(JSON.parse(cleaned))
    } catch {
      return null
    }
  }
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
        return unwrapJsonValue(JSON.parse(m[1].trim()))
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
      return unwrapJsonValue(JSON.parse(text.slice(start, end + 1)))
    } catch {
      /* noop */
    }
  }
  // Whole-body JSON, which is how a schema-constrained model replies when the
  // JSON object itself arrives wrapped as a string literal.
  const whole = text.trim()
  if (whole.startsWith('{') || whole.startsWith('[') || whole.startsWith('"')) {
    try {
      return unwrapJsonValue(JSON.parse(whole))
    } catch {
      /* noop */
    }
  }
  // Robust truncated / malformed JSON repair
  const repaired = tryRepairTruncatedJson(text)
  if (repaired !== null) return repaired

  return null
}

export interface NoteGenOutput {
  title: string
  content: string
  tags?: string[]
  key_takeaway?: string
}

function stripJsonEscapes(text: string): string {
  let out = text.trim()
  if (out.length > 1 && out.startsWith('"') && out.endsWith('"')) {
    try {
      const inner = JSON.parse(out)
      if (typeof inner === 'string') out = inner
    } catch {
      /* keep original */
    }
  }
  return out
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\t/g, '\t')
    .replace(/\\\\/g, '\\')
    .trim()
}

function toTitleCase(s: string): string {
  return s
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const SENTENCE_END = /[.!?]/

/**
 * True when the text carries no real prose: no sentence punctuation, and either
 * a single short fragment or a bare comma-separated word list. Such text is
 * what a model emits when it answers with keywords instead of a note, and it
 * must never become the note body.
 */
function isDegenerateNoteText(text: string): boolean {
  const t = text.trim()
  if (!t) return true
  // Real prose almost always carries sentence punctuation, a colon, a newline,
  // or a parenthetical. If none of those are present and it is a short run of
  // words, it is a keyword list rather than a written note.
  if (SENTENCE_END.test(t) || t.includes('\n') || t.includes(':') || t.includes(';')) return false
  const letters = t.replace(/[^A-Za-z]/g, '')
  if (letters.length < 12) return true
  const words = t.split(/\s+/).filter(Boolean)
  if (words.length < 3) return true
  // Comma-separated list: definitely keywords.
  if (t.includes(',')) return true
  // Space-separated run of words with no sentence structure. A genuine note
  // fragment ("the core mechanism of self attention") still reads as prose but
  // here we have no punctuation at all across several words, so treat it as a
  // keyword list unless it is reasonably long.
  if (t.length < 120) return true
  return false
}

/** Pulls a usable note out of a JSON array of strings. */
function noteFromStringArray(items: string[]): NoteGenOutput | null {
  const cleaned = items.map((s) => s.trim()).filter(Boolean)
  if (cleaned.length === 0) return null
  const concepts = cleaned
    .map((s) => (/^[A-Za-z][A-Za-z0-9 -]{1,48}$/.test(s) ? s : null))
    .filter((s): s is string => s !== null)
  if (concepts.length === 0) return null
  const title = toTitleCase(concepts[0])
  const bulletList = concepts.map((c) => `- **${c}**`).join('\n')
  const content = [
    `The model returned key concepts rather than a written note. Key ideas from this passage:`,
    '',
    bulletList,
    '',
    `> **Note:** Re-run \`/note\` with a more specific instruction (for example \`/note explain the mechanism in detail\`) for a full explanation.`,
  ].join('\n')
  return { title, content, tags: concepts.slice(0, 6) }
}

export function validateNoteGen(input: unknown, rawTextFallback?: string): { valid: boolean; data: NoteGenOutput } {
  let unwrapped = unwrapJsonValue(input)
  if (!unwrapped && rawTextFallback) {
    unwrapped = tryRepairTruncatedJson(rawTextFallback)
  }

  if (isObject(unwrapped) && typeof unwrapped.title === 'string' && typeof unwrapped.content === 'string') {
    const title = unwrapped.title.trim()
    const content = unwrapped.content.trim()
    const tags = Array.isArray(unwrapped.tags)
      ? (unwrapped.tags.filter((t): t is string => typeof t === 'string' && !!t.trim()))
      : undefined
    const key_takeaway = typeof unwrapped.key_takeaway === 'string' ? unwrapped.key_takeaway.trim() : undefined
    if (title && content) {
      return { valid: true, data: { title, content, tags, key_takeaway } }
    }
  }

  // A JSON array of strings is a keyword list, not a note. Turn it into one.
  if (Array.isArray(unwrapped)) {
    const items = unwrapped.filter((x): x is string => typeof x === 'string')
    if (items.length > 0) {
      const salvaged = noteFromStringArray(items)
      if (salvaged) return { valid: true, data: salvaged }
    }
  }

  // Object with the right shape under different key names (topic/summary,
  // note/body, heading/text). Salvage rather than dumping the raw JSON.
  if (isObject(unwrapped)) {
    const pick = (...keys: string[]): string | undefined => {
      for (const k of keys) {
        const v = (unwrapped as Record<string, unknown>)[k]
        if (typeof v === 'string' && v.trim()) return v.trim()
      }
      return undefined
    }
    const title = pick('title', 'topic', 'heading', 'name', 'subject')
    const content = pick('content', 'summary', 'body', 'text', 'note', 'markdown')
    if (title && content && !isDegenerateNoteText(content)) {
      const tags = Array.isArray((unwrapped as Record<string, unknown>).tags)
        ? ((unwrapped as Record<string, unknown>).tags as unknown[]).filter((t): t is string => typeof t === 'string' && !!t.trim())
        : undefined
      const key_takeaway = pick('key_takeaway', 'takeaway', 'keyTakeaway')
      return { valid: true, data: { title, content, tags, key_takeaway } }
    }
    if (title && content) {
      return { valid: true, data: { title, content } }
    }
  }

  // Direct regex extraction for raw JSON strings (especially long or truncated content):
  const rawFallback = rawTextFallback || (typeof unwrapped === 'string' ? unwrapped : '')
  if (rawFallback.trim()) {
    const titleMatch = rawFallback.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/)
    const contentMatch = rawFallback.match(/"content"\s*:\s*"((?:[^"\\]|\\.)*)(?:"|$)/)
    if (titleMatch && contentMatch) {
      const title = stripJsonEscapes(titleMatch[1]).trim()
      const content = stripJsonEscapes(contentMatch[1]).trim()
      if (title && content) {
        const tagsMatch = rawFallback.match(/"tags"\s*:\s*\[([^\]]*)\]/)
        let tags: string[] | undefined
        if (tagsMatch) {
          tags = tagsMatch[1]
            .split(',')
            .map((t) => t.replace(/["'\s]/g, ''))
            .filter(Boolean)
        }
        const takeawayMatch = rawFallback.match(/"(?:key_)?takeaway"\s*:\s*"((?:[^"\\]|\\.)*)"/)
        const key_takeaway = takeawayMatch ? stripJsonEscapes(takeawayMatch[1]).trim() : undefined
        return { valid: true, data: { title, content, tags, key_takeaway } }
      }
    }
  }

  // Fallback for markdown-formatted response or prose:
  const text = stripJsonEscapes(typeof unwrapped === 'string' ? unwrapped : (rawTextFallback || ''))
  if (text.trim()) {
    const fromArray = (() => {
      try {
        const parsedMaybe = JSON.parse(text.trim())
        if (Array.isArray(parsedMaybe)) {
          return noteFromStringArray(parsedMaybe.filter((x): x is string => typeof x === 'string'))
        }
      } catch {
        return null
      }
      return null
    })()
    if (fromArray) return { valid: true, data: fromArray }

    // ONLY treat as keyword list if it is short (< 120 chars) and lacks prose punctuation!
    // NEVER discard actual long text or markdown!
    if (isDegenerateNoteText(text) && text.length < 120) {
      const parts = text
        .replace(/^[["']|[\]"']+$/g, '')
        .split(/[,;\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
      let salvaged = noteFromStringArray(parts)
      if (!salvaged) {
        salvaged = noteFromStringArray(
          text
            .replace(/^[["']|[\]"']+$/g, '')
            .split(/\s+/)
            .map((s) => s.trim())
            .filter(Boolean),
        )
      }
      if (salvaged) return { valid: true, data: salvaged }
    }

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
  errors: string[]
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
        diagram?: string
        layout?: '2-column' | 'single' | 'split-card' | 'hero-math'
        objectives?: string[]
        self_assessment?: string[]
      }[]
    }[]
  }
} {
  if (!isObject(input)) return { valid: false, errors: ['Expected object'] }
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
      diagram?: string
      layout?: '2-column' | 'single' | 'split-card' | 'hero-math'
      objectives?: string[]
      self_assessment?: string[]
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
      diagram?: string
      layout?: '2-column' | 'single' | 'split-card' | 'hero-math'
      objectives?: string[]
      self_assessment?: string[]
    }[] = []

    for (const rs of rawSections) {
      if (!isObject(rs)) continue
      const sTitle = typeof rs.title === 'string' ? rs.title.trim() : 'Topic'
      const sContent = typeof rs.content === 'string' ? rs.content.trim() : ''
      const sTakeaway = typeof rs.takeaway === 'string' ? rs.takeaway.trim() : undefined
      const source_pages = Array.isArray(rs.source_pages)
        ? rs.source_pages.filter((p): p is number => typeof p === 'number')
        : undefined

      const sDiagram = typeof rs.diagram === 'string' && rs.diagram.trim() ? rs.diagram.trim() : undefined
      const sLayout =
        typeof rs.layout === 'string' && ['2-column', 'single', 'split-card', 'hero-math'].includes(rs.layout.trim())
          ? (rs.layout.trim() as '2-column' | 'single' | 'split-card' | 'hero-math')
          : undefined
      const objectives = Array.isArray(rs.objectives)
        ? rs.objectives.filter((o): o is string => typeof o === 'string' && !!o.trim())
        : undefined
      const self_assessment = Array.isArray(rs.self_assessment)
        ? rs.self_assessment.filter((q): q is string => typeof q === 'string' && !!q.trim())
        : undefined

      if (sContent) {
        sections.push({
          title: sTitle,
          content: sContent,
          takeaway: sTakeaway,
          source_pages,
          diagram: sDiagram,
          layout: sLayout,
          objectives,
          self_assessment,
        })
      }
    }

    if (sections.length > 0) {
      chapters.push({ title: chTitle, summary: chSummary, sections })
    }
  }

  return {
    valid: chapters.length > 0,
    errors: chapters.length > 0 ? [] : ['No chapters generated'],
    data: chapters.length > 0 ? { title, subtitle, key_themes, chapters } : undefined,
  }
}

// ── Slide Co-Pilot Edit Output Validation ─────────────────────
export interface SlideEditOutput {
  title: string
  content: string
  takeaway?: string
  diagram?: string
  layout?: '2-column' | 'single' | 'split-card' | 'hero-math'
  objectives?: string[]
  self_assessment?: string[]
  summary?: string
}

export function validateSlideEdit(input: unknown): ValidatedJson & { data?: SlideEditOutput } {
  if (!isObject(input)) return { valid: false, errors: ['Expected object from AI slide edit'] }

  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Updated Slide'
  const content = typeof input.content === 'string' && input.content.trim() ? input.content.trim() : ''
  const takeaway = typeof input.takeaway === 'string' && input.takeaway.trim() ? input.takeaway.trim() : undefined
  const diagram = typeof input.diagram === 'string' && input.diagram.trim() ? input.diagram.trim() : undefined
  const layout =
    typeof input.layout === 'string' && ['2-column', 'single', 'split-card', 'hero-math'].includes(input.layout.trim())
      ? (input.layout.trim() as '2-column' | 'single' | 'split-card' | 'hero-math')
      : undefined
  const objectives = Array.isArray(input.objectives)
    ? input.objectives.filter((o): o is string => typeof o === 'string' && !!o.trim())
    : undefined
  const self_assessment = Array.isArray(input.self_assessment)
    ? input.self_assessment.filter((q): q is string => typeof q === 'string' && !!q.trim())
    : undefined
  const summary =
    typeof input.summary === 'string' && input.summary.trim() ? input.summary.trim() : 'Updated slide content.'

  if (!content) {
    return { valid: false, errors: ['Slide content cannot be empty'] }
  }

  return {
    valid: true,
    errors: [],
    data: { title, content, takeaway, diagram, layout, objectives, self_assessment, summary },
  }
}

// ── Engineer Capstone Project Schema & Validation ─────────────
export const ENGINEER_PROJECT_SCHEMA: Schema = {
  name: 'engineer_project',
  description: 'Hands-on practical engineering capstone project tailored to the reader and their book learning gaps.',
  jsonSchema: () => ({
    type: 'object',
    properties: {
      title: { type: 'string' },
      tagline: { type: 'string' },
      tech_stack: { type: 'array', items: { type: 'string' } },
      difficulty: { type: 'string', enum: ['beginner', 'intermediate', 'advanced'] },
      user_level: { type: 'string' },
      weak_concepts_targeted: { type: 'array', items: { type: 'string' } },
      questions_addressed: { type: 'array', items: { type: 'string' } },
      overview: { type: 'string' },
      why_this_project: { type: 'string' },
      architecture_diagram: { type: 'string' },
      milestones: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            concept_connection: { type: 'string' },
            overview: { type: 'string' },
            step_by_step: { type: 'array', items: { type: 'string' } },
            starter_code: { type: 'string' },
            starter_code_filename: { type: 'string' },
            starter_code_lang: { type: 'string' },
            verification_steps: { type: 'array', items: { type: 'string' } },
            test_command: { type: 'string' },
          },
          required: ['title', 'concept_connection', 'overview', 'step_by_step'],
        },
        minItems: 3,
      },
    },
    required: ['title', 'tagline', 'tech_stack', 'overview', 'why_this_project', 'milestones'],
  }),
}

export function validateEngineerProject(input: unknown): ValidatedJson & {
  data?: {
    title: string
    tagline: string
    tech_stack: string[]
    difficulty: 'beginner' | 'intermediate' | 'advanced'
    user_level: string
    weak_concepts_targeted: string[]
    questions_addressed: string[]
    overview: string
    why_this_project: string
    architecture_diagram?: string
    milestones: {
      id: string
      title: string
      concept_connection: string
      overview: string
      step_by_step: string[]
      starter_code?: string
      starter_code_filename?: string
      starter_code_lang?: string
      verification_steps: string[]
      test_command?: string
      completed: boolean
    }[]
  }
} {
  if (!isObject(input)) return { valid: false, errors: ['Expected object from AI project generator'] }

  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : 'Hands-on Engineering Capstone'
  const tagline = typeof input.tagline === 'string' && input.tagline.trim() ? input.tagline.trim() : 'Put book principles into production-grade code.'
  const tech_stack = Array.isArray(input.tech_stack)
    ? input.tech_stack.filter((s): s is string => typeof s === 'string' && !!s.trim())
    : ['TypeScript']
  const diffRaw = typeof input.difficulty === 'string' ? input.difficulty.toLowerCase().trim() : 'intermediate'
  const difficulty: 'beginner' | 'intermediate' | 'advanced' =
    diffRaw === 'beginner' || diffRaw === 'advanced' ? diffRaw : 'intermediate'
  const user_level = typeof input.user_level === 'string' && input.user_level.trim() ? input.user_level.trim() : 'Intermediate'
  const weak_concepts_targeted = Array.isArray(input.weak_concepts_targeted)
    ? input.weak_concepts_targeted.filter((c): c is string => typeof c === 'string' && !!c.trim())
    : []
  const questions_addressed = Array.isArray(input.questions_addressed)
    ? input.questions_addressed.filter((q): q is string => typeof q === 'string' && !!q.trim())
    : []
  const overview = typeof input.overview === 'string' && input.overview.trim() ? input.overview.trim() : ''
  const why_this_project = typeof input.why_this_project === 'string' && input.why_this_project.trim() ? input.why_this_project.trim() : ''
  const architecture_diagram = typeof input.architecture_diagram === 'string' && input.architecture_diagram.trim() ? input.architecture_diagram.trim() : undefined

  const rawMilestones = Array.isArray(input.milestones) ? input.milestones : []
  const milestones = rawMilestones.map((m, idx) => {
    const obj = isObject(m) ? m : {}
    const mId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `m_${idx + 1}`
    const mTitle = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : `Milestone ${idx + 1}`
    const concept_connection = typeof obj.concept_connection === 'string' && obj.concept_connection.trim() ? obj.concept_connection.trim() : 'Core book architecture'
    const mOverview = typeof obj.overview === 'string' && obj.overview.trim() ? obj.overview.trim() : ''
    const step_by_step = Array.isArray(obj.step_by_step)
      ? obj.step_by_step.filter((s): s is string => typeof s === 'string' && !!s.trim())
      : []
    const starter_code = typeof obj.starter_code === 'string' && obj.starter_code.trim() ? obj.starter_code.trim() : undefined
    const starter_code_filename = typeof obj.starter_code_filename === 'string' && obj.starter_code_filename.trim() ? obj.starter_code_filename.trim() : undefined
    const starter_code_lang = typeof obj.starter_code_lang === 'string' && obj.starter_code_lang.trim() ? obj.starter_code_lang.trim() : undefined
    const verification_steps = Array.isArray(obj.verification_steps)
      ? obj.verification_steps.filter((v): v is string => typeof v === 'string' && !!v.trim())
      : []
    const test_command = typeof obj.test_command === 'string' && obj.test_command.trim() ? obj.test_command.trim() : undefined

    return {
      id: mId,
      title: mTitle,
      concept_connection,
      overview: mOverview,
      step_by_step,
      starter_code,
      starter_code_filename,
      starter_code_lang,
      verification_steps,
      test_command,
      completed: false,
    }
  })

  if (!overview || milestones.length === 0) {
    return { valid: false, errors: ['Project overview and milestones cannot be empty'] }
  }

  return {
    valid: true,
    errors: [],
    data: {
      title,
      tagline,
      tech_stack,
      difficulty,
      user_level,
      weak_concepts_targeted,
      questions_addressed,
      overview,
      why_this_project,
      architecture_diagram,
      milestones,
    },
  }
}
