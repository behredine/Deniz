// Smart contents enrichment.
//
// Two independent sources of structure, kept clearly distinguishable:
//
//   1. The book itself - its table of contents, its headings, or a re-parse of
//      the original file. Authoritative: real titles and real page numbers.
//   2. The AI's own knowledge of a title, used when the file yields nothing.
//      Titles then come from the model's memory of the book, so they are
//      labelled as such and are never given invented page numbers.
//
// Either way the entries, their order and their nesting are real. The AI only
// writes explanations, and it is never allowed to invent placeholder entries.

import { exec, queryAll, genId, timestamp } from '../db'
import { askAI, extractJsonBlock } from './index'
import { retrieveNodeContext, type NodeCitation } from '../retrieval'
import { useAI } from '../../stores/useAI'
import { isDefaultAIProvider } from './omniroute'
import { replaceSections } from '../tocRebuild'
import type { DocumentSection } from '../../types'
import type { ParsedSection } from '../parsers'

export type TocSource = 'book' | 'ai' | 'none'

export interface TocEntryNode {
  id: string
  title: string
  level: number
  startPage?: number
  endPage?: number
  parentId: string | null
  children: TocEntryNode[]
  summary?: string
  keyPoints: string[]
}

export interface EnrichmentPayload {
  summary?: string
  key_points: string[]
}

export class NoProviderError extends Error {
  constructor(message = 'No AI provider is configured. Add one in Settings to use this.') {
    super(message)
  }
}

/** Raised when the model does not know the book, rather than guessing at it. */
export class BookNotRecognisedError extends Error {
  constructor(title: string) {
    super(
      `The AI does not recognise "${title}", so it cannot supply its contents. ` +
        `Contents can only be read from the file itself — try “Rebuild from book”.`,
    )
  }
}

function requireProvider() {
  const state = useAI.getState()
  const provider = state.activeProvider
  if (!provider || !provider.enabled || !(isDefaultAIProvider(provider) || provider.api_key)) {
    throw new NoProviderError()
  }
  return provider
}

/**
 * Builds the entry tree from stored sections. The hierarchy is derived from
 * `level` rather than `parent_id`, because sections recovered by different
 * parsers disagree on what `parent_id` holds.
 */
export function buildTocTree(sections: DocumentSection[]): TocEntryNode[] {
  const ordered = [...sections].sort((a, b) => a.order_index - b.order_index)
  const roots: TocEntryNode[] = []
  const stack: TocEntryNode[] = []

  for (const section of ordered) {
    const node: TocEntryNode = {
      id: section.id,
      title: section.title,
      level: section.level,
      startPage: section.start_page ?? undefined,
      endPage: section.end_page ?? undefined,
      parentId: null,
      children: [],
      keyPoints: [],
    }
    while (stack.length && stack[stack.length - 1].level >= node.level) stack.pop()
    const parent = stack[stack.length - 1]
    if (parent) {
      node.parentId = parent.id
      parent.children.push(node)
    } else {
      roots.push(node)
    }
    stack.push(node)
  }
  return roots
}

/** Flattens the tree, keeping document order, for rendering. */
export function flattenToc(nodes: TocEntryNode[], depth = 0): { node: TocEntryNode; depth: number }[] {
  const out: { node: TocEntryNode; depth: number }[] = []
  for (const node of nodes) {
    out.push({ node, depth })
    out.push(...flattenToc(node.children, depth + 1))
  }
  return out
}

/**
 * Chapters are the top-level entries. Levels are 1-based, so anything at level
 * 1 or shallower is a chapter even when it appears deeper in the list (some
 * parsers nest parts under a part).
 */
export function isChapterNode(node: TocEntryNode): boolean {
  return node.level <= 1
}

export function chapterSubtopics(chapter: TocEntryNode): TocEntryNode[] {
  return flattenToc(chapter.children).map((item) => item.node)
}

// ── Source tracking ───────────────────────────────────────────
// The reader's Outline and the rest of the app treat document_sections the same
// whatever produced it, so where the structure came from is recorded alongside
// the document instead.

export async function getTocSource(documentId: string): Promise<TocSource> {
  const rows = await queryAll<{ metadata_json: string | null }>(
    'SELECT metadata_json FROM documents WHERE id = ?1',
    [documentId],
  )
  if (!rows[0]?.metadata_json) return 'none'
  try {
    const parsed = JSON.parse(rows[0].metadata_json) as { toc_source?: TocSource }
    return parsed.toc_source ?? 'none'
  } catch {
    return 'none'
  }
}

export async function setTocSource(documentId: string, source: TocSource): Promise<void> {
  const rows = await queryAll<{ metadata_json: string | null }>(
    'SELECT metadata_json FROM documents WHERE id = ?1',
    [documentId],
  )
  let meta: Record<string, unknown> = {}
  if (rows[0]?.metadata_json) {
    try {
      meta = JSON.parse(rows[0].metadata_json) as Record<string, unknown>
    } catch {
      meta = {}
    }
  }
  meta.toc_source = source
  await exec('UPDATE documents SET metadata_json = ?1, updated_at = ?2 WHERE id = ?3', [
    JSON.stringify(meta),
    timestamp(),
    documentId,
  ])
}

export interface KnowledgeTocResult {
  chapters: number
  source: TocSource
}

// ── AI-knowledge table of contents ─────────────────────────────

interface KnowledgeTocPayload {
  known: boolean
  chapters: {
    title: string
    summary?: string
    key_points?: string[]
    subtopics?: { title: string; summary?: string; key_points?: string[] }[]
  }[]
}

/**
 * Asks the AI for a book's table of contents from its own knowledge, using only
 * the title and author. Used when the file itself yields no structure.
 *
 * No page numbers are produced: they cannot be known without the text, and
 * inventing them would send the reader to the wrong place. Entries that fail
 * the "does this book exist" check are refused rather than guessed at.
 */
export async function generateTocFromKnowledge(opts: {
  documentId: string
  title: string
  author?: string
  /** Opening pages, used only to confirm the edition and not to invent pages. */
  openingExcerpt?: string
}): Promise<KnowledgeTocResult> {
  const provider = requireProvider()
  const identity = opts.author ? `"${opts.title}" by ${opts.author}` : `"${opts.title}"`

  const response = await askAI(
    {
      // 'chat', not 'chapter_detect': this asks what the model knows about a
      // title rather than extracting structure from supplied pages, and the
      // chapter_detect prompt is written to require document excerpts.
      operation: 'chat',
      jsonMode: true,
      // A full table of contents with a summary per entry runs well past the
      // normal chat budget; a truncated response is not parseable JSON.
      maxTokens: 16000,
      timeoutMs: 180000,
      prompt: `Give the table of contents of the book ${identity}.

${opts.openingExcerpt ? `The file begins with this text, which identifies the edition:\n"""\n${opts.openingExcerpt.slice(0, 1200)}\n"""\n\n` : ''}Rules:
- If you do not know this book, or are unsure which book the title refers to, reply {"known": false, "chapters": []}. Do not guess and do not invent a plausible-sounding contents list.
- If you know it, list its chapters in the order they appear, using the book's real chapter titles.
- Include the subtopics or sections under each chapter when you know them.
- Do not include page numbers.
- Never use placeholder titles such as "Introduction", "Background", "General Concepts" or "Conclusion" unless that is genuinely a heading in the book.

Respond ONLY with JSON:
{"known": true, "chapters": [{"title": "...", "summary": "one or two sentences on what the chapter covers", "key_points": ["..."], "subtopics": [{"title": "...", "summary": "...", "key_points": ["..."]}]}]}`,
    },
    { provider, providerKind: provider.kind, strategy: 'quality' },
  )

  const raw = extractJsonBlock(response.text)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('The provider returned invalid JSON for the table of contents.')
  }
  const payload = raw as unknown as KnowledgeTocPayload

  if (payload.known === false || !Array.isArray(payload.chapters) || payload.chapters.length === 0) {
    throw new BookNotRecognisedError(opts.title)
  }

  // Flatten to the same shape the parsers emit so one insert path serves both.
  const sections: ParsedSection[] = []
  const explanations: { title: string; summary: string; keyPoints: string[] }[] = []
  let order = 0

  for (const chapter of payload.chapters) {
    const title = typeof chapter.title === 'string' ? chapter.title.trim() : ''
    if (!title) continue

    sections.push({
      title,
      level: 1,
      depth: 0,
      order_index: order++,
      start_offset: 0,
      end_offset: 0,
      word_count: 0,
    })
    if (chapter.summary) {
      explanations.push({ title, summary: chapter.summary, keyPoints: toStrings(chapter.key_points) })
    }

    for (const topic of chapter.subtopics ?? []) {
      const subTitle = typeof topic.title === 'string' ? topic.title.trim() : ''
      if (!subTitle) continue
      sections.push({
        title: subTitle,
        level: 2,
        depth: 1,
        order_index: order++,
        start_offset: 0,
        end_offset: 0,
        word_count: 0,
      })
      if (topic.summary) {
        explanations.push({ title: subTitle, summary: topic.summary, keyPoints: toStrings(topic.key_points) })
      }
    }
  }

  if (sections.length === 0) throw new BookNotRecognisedError(opts.title)

  await replaceSections(opts.documentId, sections)

  // The model already wrote the explanations, so store them instead of making
  // the reader pay for an Enrich pass.
  await exec('DELETE FROM concepts WHERE document_id = ?1', [opts.documentId])
  const stored = await queryAll<{ id: string; title: string }>(
    'SELECT id, title FROM document_sections WHERE document_id = ?1',
    [opts.documentId],
  )
  for (const note of explanations) {
    const match = stored.find((section) => section.title === note.title)
    if (!match) continue
    await exec(
      `INSERT INTO concepts (id, document_id, section_id, parent_id, name, definition, level, importance, page_number, order_index, depth, cache_state)
       VALUES (?,?,?,NULL,?,?,2,0.9,?,0,0,'generated')`,
      [
        genId(),
        opts.documentId,
        match.id,
        note.title,
        JSON.stringify({ summary: note.summary, key_points: note.keyPoints }),
        null,
      ],
    )
  }

  await setTocSource(opts.documentId, 'ai')
  return { chapters: sections.filter((section) => section.level <= 1).length, source: 'ai' }
}

function toStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 5)
}

/**
 * Explains one chapter and all of its subtopics in a single AI request.
 * Existing entries are passed in by title and must be echoed back unchanged,
 * so the model can only add prose, never restructure the contents.
 */
export async function enrichChapter(opts: {
  documentId: string
  chapter: TocEntryNode
  subtopics: TocEntryNode[]
  documentTitle: string
}): Promise<{ summary?: string; subtopics: Record<string, EnrichmentPayload> }> {
  const provider = requireProvider()
  const { chapter, subtopics, documentTitle } = opts

  const context = await retrieveNodeContext({
    documentId: opts.documentId,
    startPage: chapter.startPage,
    endPage: chapter.endPage ?? chapter.startPage,
    maxPages: 10,
  })

  const outline = [
    `Chapter: ${chapter.title}`,
    ...subtopics.map((topic, index) => `  ${index + 1}. ${topic.title}`),
  ].join('\n')

  const response = await askAI(
    {
      operation: 'explain',
      jsonMode: true,
      prompt: `Below is a table of contents taken from the book "${documentTitle}".
Use ONLY the excerpts to write short, plain-language explanations.

${outline}

Excerpts (pages ${context.startPage ?? '?'}-${context.endPage ?? '?'}):
${context.chunks.join('\n\n').slice(0, 18000)}

Respond ONLY with JSON of exactly this shape:
{
  "summary": "2-3 sentences on what this chapter covers, grounded in the excerpts",
  "subtopics": [
${subtopics
  .map(
    (topic) => `    {"title": ${JSON.stringify(topic.title)}, "summary": "1-2 sentences on this subtopic", "key_points": ["up to 3 short takeaways"]}`,
  )
  .join(',\n')}
  ]
}

Rules:
- Copy every "title" value exactly as given above. Do not rename, merge, split, reorder or add entries.
- Keep each summary to 1-2 sentences. Be concrete to this book, not generic.`,
      context: {
        document_id: opts.documentId,
        page_number: chapter.startPage,
        section_title: chapter.title,
        chunks: context.chunks,
      },
    },
    { provider, providerKind: provider.kind, strategy: 'balanced' },
  )

  const raw = extractJsonBlock(response.text)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('The provider returned invalid JSON for this chapter.')
  }
  const value = raw as Record<string, unknown>

  const summary = typeof value.summary === 'string' && value.summary.trim() ? value.summary.trim() : undefined

  // Index by normalised title so the result maps onto the real entries even if
  // the model changes surrounding whitespace.
  const byTitle = new Map<string, EnrichmentPayload>()
  if (Array.isArray(value.subtopics)) {
    for (const item of value.subtopics) {
      if (!item || typeof item !== 'object') continue
      const record = item as Record<string, unknown>
      if (typeof record.title !== 'string') continue
      byTitle.set(record.title.trim().toLowerCase(), {
        summary: typeof record.summary === 'string' && record.summary.trim() ? record.summary.trim() : undefined,
        key_points: Array.isArray(record.key_points)
          ? record.key_points.filter((point): point is string => typeof point === 'string').slice(0, 5)
          : [],
      })
    }
  }

  // Match against the real entries; unmatched subtopics simply stay unenriched.
  const matched: Record<string, EnrichmentPayload> = {}
  for (const topic of subtopics) {
    const hit = byTitle.get(topic.title.trim().toLowerCase())
    if (hit) matched[topic.id] = hit
  }

  return { summary, subtopics: matched }
}

/** Persists a chapter explanation and its subtopic explanations. */
export async function saveChapterEnrichment(opts: {
  documentId: string
  chapter: TocEntryNode
  summary?: string
  subtopics: Record<string, EnrichmentPayload>
}): Promise<void> {
  const { chapter, summary, subtopics } = opts
  if (summary) await upsertExplanation(opts.documentId, chapter.id, summary, [])
  for (const [sectionId, payload] of Object.entries(subtopics)) {
    if (!payload.summary && payload.key_points.length === 0) continue
    await upsertExplanation(opts.documentId, sectionId, payload.summary ?? '', payload.key_points)
  }
  await exec('UPDATE documents SET updated_at = ?1, chapters_done = 1 WHERE id = ?2', [timestamp(), opts.documentId])
}

async function upsertExplanation(
  documentId: string,
  sectionId: string,
  summary: string,
  keyPoints: string[],
): Promise<void> {
  const definition = JSON.stringify({ summary, key_points: keyPoints })
  const existing = await queryAll<{ id: string }>(
    'SELECT id FROM concepts WHERE document_id = ?1 AND section_id = ?2 LIMIT 1',
    [documentId, sectionId],
  )
  if (existing.length > 0) {
    await exec('UPDATE concepts SET definition = ?1, cache_state = ?2 WHERE id = ?3', [
      definition,
      'generated',
      existing[0].id,
    ])
    return
  }
  await exec(
    `INSERT INTO concepts (id, document_id, section_id, parent_id, name, definition, level, importance, page_number, order_index, depth, cache_state)
     VALUES (?,?,?,NULL,?,?,1,0.9,?,0,0,'generated')`,
    [genId(), documentId, sectionId, '', definition, null],
  )
}

/** Loads stored explanations so the tree can be annotated on render. */
export async function loadExplanations(
  documentId: string,
): Promise<Map<string, EnrichmentPayload>> {
  const rows = await queryAll<{ section_id: string; definition: string }>(
    'SELECT section_id, definition FROM concepts WHERE document_id = ?1 AND section_id IS NOT NULL',
    [documentId],
  )
  const out = new Map<string, EnrichmentPayload>()
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.definition) as Record<string, unknown>
      out.set(row.section_id, {
        summary: typeof parsed.summary === 'string' ? parsed.summary : undefined,
        key_points: Array.isArray(parsed.key_points)
          ? parsed.key_points.filter((point): point is string => typeof point === 'string').slice(0, 5)
          : [],
      })
    } catch {
      // A legacy row holding plain text still shows as the summary.
      out.set(row.section_id, { summary: row.definition, key_points: [] })
    }
  }
  return out
}

export interface NodeAnswer {
  text: string
  citations: NodeCitation[]
}

/**
 * Answers a question about one entry, grounded in that entry's own pages.
 * History is passed through so the thread stays coherent across turns.
 */
export async function askAboutEntry(opts: {
  documentId: string
  node: TocEntryNode
  question: string
  history: { role: 'user' | 'assistant'; text: string }[]
}): Promise<NodeAnswer> {
  const provider = requireProvider()
  const context = await retrieveNodeContext({
    documentId: opts.documentId,
    startPage: opts.node.startPage,
    endPage: opts.node.endPage ?? opts.node.startPage,
    query: opts.question,
    maxPages: 8,
  })

  const transcript = opts.history
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'Student' : 'Tutor'}: ${turn.text}`)
    .join('\n')

  const response = await askAI(
    {
      operation: 'chat',
      prompt: `You are answering about one entry from the table of contents of "${opts.node.title}".

${transcript ? `Conversation so far:\n${transcript}\n\n` : ''}Excerpts from this entry (pages ${context.startPage ?? '?'}-${context.endPage ?? '?'}):
${context.chunks.join('\n\n').slice(0, 14000)}

Student question: ${opts.question}

Answer using only these excerpts. Be concise and plain. If the excerpts do not cover it, say so plainly instead of guessing. Cite page numbers inline like (p. 12).`,
      context: {
        document_id: opts.documentId,
        page_number: opts.node.startPage,
        section_title: opts.node.title,
        chunks: context.chunks,
      },
    },
    { provider, providerKind: provider.kind, strategy: 'balanced' },
  )

  return { text: response.text.trim(), citations: context.citations }
}