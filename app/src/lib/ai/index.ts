// AI facade — the single entry point for application code talking to AI.
// Handles: retrieval-informed context building, model routing, caching,
// usage recording, and error handling with graceful fallbacks.

import type { AIContext, AIOperation, AIProvider, AIProviderKind, Note, CompiledNotebook } from '../../types'
import { db } from './cache'
import { pickModel, estimateCost } from './router'
import { createProvider, type ChatMessage } from './providers'
import {
  extractJsonBlock,
  sanitizeChatOutput,
  validateQuiz,
  validateConceptExtract,
  validateChapterDetect,
  validateNoteGen,
  validateNotebookCompile,
  type NoteGenOutput,
} from './schemas'
import { TOKEN_BUDGETS, compactExcerpt, firstAndLastSlices, trimToTokens } from './budget'

export interface AIRequest {
  operation: AIOperation
  prompt: string
  context?: AIContext
  /** Recent messages in the conversation for multi-turn chat context. */
  history?: { role: 'user' | 'assistant'; content: string }[]
  providerOverrideId?: string
  modelOverride?: string
  jsonMode?: boolean
  /** Overrides the per-operation output budget for unusually large responses. */
  maxTokens?: number
  /** Overrides the default request timeout. */
  timeoutMs?: number
}

export interface AIResponse {
  text: string
  model: string
  provider: string
  cached: boolean
  tokensIn: number
  tokensOut: number
  costUsd: number
  latencyMs: number
}

const providerCache = new Map<string, ReturnType<typeof createProvider>>()

export async function getProvider(provider: AIProvider): Promise<ReturnType<typeof createProvider>> {
  const key = `${provider.id}:${provider.api_key.slice(0, 8)}`
  const cached = providerCache.get(key)
  if (cached) return cached
  const client = createProvider(provider)
  providerCache.set(key, client)
  return client
}

export async function askAI(req: AIRequest, settings: {
  provider: AIProvider
  providerKind: AIProviderKind
  strategy: 'fast' | 'balanced' | 'quality'
}): Promise<AIResponse> {
  const decision = pickModel(req.operation, settings.providerKind, req.modelOverride)

  const isFollowUp = !!(req.history && req.history.length > 0)
  // Build minimal context.
  const contextText = buildContextText(req.context, req.operation)
  const systemPrompt = buildSystemPrompt(req.operation, { isFollowUp })

  const rawMessages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
  ]

  // Multi-turn conversational history: include recent turns so model maintains context and avoids re-introducing itself
  if (req.history && req.history.length > 0) {
    const recent = req.history.slice(-8)
    for (const h of recent) {
      rawMessages.push({
        role: h.role,
        content: trimToTokens(h.content, 400),
      })
    }
  }

  rawMessages.push({
    role: 'user',
    content: `${contextText ? contextText + '\n\n---\n\n' : ''}${req.prompt}`,
  })

  const messages = normalizeChatMessages(rawMessages)

  // Cache check (exact + normalized).
  const cacheKey = `ai:${req.operation}:${hash([...messages.map((m) => m.content)].join('|')).slice(0, 48)}`
  const cached = await db.cache.get<string>(cacheKey)
  if (cached && !req.jsonMode) {
    const parsed = JSON.parse(cached) as AIResponse
    return { ...parsed, cached: true }
  }

  const client = await getProvider(settings.provider)
  const result = await client.chat(messages, {
    model: decision.model,
    jsonMode: req.jsonMode,
    maxTokens:
      req.maxTokens ??
      (req.operation === 'quiz_gen' ? 1200 : req.operation === 'knowledge_map' ? 900 : 2400),
    temperature: req.operation === 'quiz_gen' ? 0.4 : 0.7,
    timeoutMs: req.timeoutMs,
  })

  const cleanedText = req.jsonMode ? result.text : sanitizeChatOutput(result.text, { isFollowUp })
  const cost = estimateCost(result.tokensIn, result.tokensOut, result.model)
  const response: AIResponse = {
    text: cleanedText,
    model: result.model,
    provider: result.provider,
    cached: false,
    tokensIn: result.tokensIn,
    tokensOut: result.tokensOut,
    costUsd: cost,
    latencyMs: result.latencyMs,
  }

  if (!req.jsonMode) {
    await db.cache.set(cacheKey, JSON.stringify(response))
  }
  await recordUsage(response, req.operation)
  return response
}

// ── Retrieval-informed context builder ─────────────────────────
function buildContextText(ctx: AIContext | undefined, operation: AIOperation): string {
  if (!ctx) return ''
  const parts: string[] = []
  if (ctx.section_title) parts.push(`[Current section: ${ctx.section_title}]`)
  if (ctx.page_number) parts.push(`[Current page: ${ctx.page_number}]`)
  if (ctx.selected_text) {
    // Selection Q&A is deliberately excerpt-only: selected text plus one
    // short neighboring sentence, never a full page or chapter.
    const selected = compactExcerpt(ctx.selected_text, TOKEN_BUDGETS.selection)
    const surrounding = ctx.chunks?.find((chunk) => !chunk.includes(selected.slice(0, 40))) ?? ''
    parts.push(`[Selected text]\n${selected}`)
    if (surrounding) parts.push(`[Nearby context]\n${compactExcerpt(surrounding, TOKEN_BUDGETS.selectionContext)}`)
  } else if (ctx.chunks && ctx.chunks.length) {
    const joined = ctx.chunks.slice(0, operation === 'quiz_gen' ? 4 : 8).join('\n\n')
    const budget = operation === 'knowledge_map' || operation === 'chapter_detect' ? TOKEN_BUDGETS.chapter : operation === 'quiz_gen' ? TOKEN_BUDGETS.quiz : TOKEN_BUDGETS.default
    parts.push(`[Relevant document excerpts]\n${operation === 'knowledge_map' ? firstAndLastSlices(joined, budget) : trimToTokens(joined, budget)}`)
  }
  return parts.join('\n\n')
}

function buildSystemPrompt(op: AIOperation, options?: { isFollowUp?: boolean }): string {
  const base =
    'You are Deniz, an AI tutor embedded in a learning environment. ' +
    'You help the reader understand their document deeply. Be precise and honest; ' +
    'admit when context is insufficient rather than guessing. Match the tone of the material.'
  switch (op) {
    case 'quiz_gen':
      return (
        base +
        ' Generate a multiple-choice quiz that tests deep conceptual understanding of the core subject matter taught in the chapter. ' +
        'STRICT RULES: ' +
        '1. Questions MUST ONLY test educational ideas, theories, definitions, mechanisms, and principles from the lesson. ' +
        '2. NEVER ask questions about who the book is dedicated to, author personal anecdotes, publisher details, copyright, preface commentary, or book metadata. ' +
        '3. If any dedication or intro front-matter is present in the excerpts, completely ignore it. ' +
        'Respond ONLY with JSON matching: {"title":string,"difficulty":string,"questions":[{"question":string,"options":[string × 4],"correct_idx":number 0-3,"explanation":string,"concept":string}]}. ' +
        'Do not include anything outside the JSON object.'
      )
    case 'concept_extract':
      return (
        base +
        ' Extract the key concepts and their sub-concepts from the provided document excerpt. ' +
        'Respond ONLY with JSON: {"concepts":[{"name":string,"definition":string,"level":number(0-5),"importance":number(0-1),"children":[string]}]}.'
      )
    case 'comprehension':
      return (
        base +
        ' Generate exactly 3 multiple-choice questions based ONLY on the provided page content. ' +
        'Questions must test understanding of the key ideas on this page. ' +
        'Respond ONLY with JSON: {"questions":[{"question":string,"options":[string × 4],"correct_idx":number,"explanation":string}]}.'
      )
    case 'chapter_detect':
      return (
        base +
        ' You are an expert textbook curriculum and document structure analyzer. ' +
        'Extract the chapters of the book and the subtopics within each, using the document\'s own table of contents, section headings and running titles. ' +
        'For each subtopic, provide a short and precise explanation based strictly on the material given, along with 2-3 key points. ' +
        'Every chapter and subtopic title MUST be copied verbatim from the book. ' +
        'Never invent, generalise or rename entries, and never produce placeholder titles such as "Background", "Introduction", "Core Concepts" or "Practical Optimization". ' +
        'If the excerpts contain no recognisable structure, return {"chapters":[]} rather than guessing. ' +
        'Respond ONLY with valid JSON matching: {"chapters":[{"chapter_number":string|number,"title":string,"start_page":number,"end_page":number,"subtopics":[{"title":string,"start_page":number,"explanation":string,"key_points":[string]}]}]}.'
      )
    case 'knowledge_map':
      return (
        base +
        ' Enrich exactly the supplied knowledge-map node using only the supplied source excerpts. ' +
        'Return ONLY valid JSON in this shape: {"summary":string,"key_concepts":[string],"analogy":string,"children":[{"title":string,"summary":string}]}. ' +
        'The summary must be one intuitive sentence, key_concepts must contain at most 6 short items, analogy must be memorable but faithful, and children must be empty when the source does not support new child concepts.'
      )
    case 'notebook':
      return (
        base +
        ' You are helping assemble a personalized study notebook from structured learning data. ' +
        'Use the provided data. Focus most attention on weak concepts per the learning history.'
      )
    case 'classify':
      return base + ' Classify the following input concisely.'
    case 'note_gen':
      return (
        base +
        ' You are creating a high-yield, structured study note for a student. ' +
        'CRITICAL RULES FOR STUDY NOTES: ' +
        '1. Be concise, technically precise, and self-contained so the note is valuable on its own for long-term revision. ' +
        '2. Use the selected passage or book context as the primary source, while accurately incorporating any additional user instructions. ' +
        '3. Structure the note with appropriate elements: a short descriptive title, core idea, essential key details, mechanisms or step-by-step sequences when helpful, intuitive examples when useful, and a memorable takeaway. ' +
        '4. Preserve critical definitions, equations, relationships, and technical distinctions. ' +
        '5. Format mathematical equations with standard LaTeX notation: use $...$ for inline math and $$...$$ on its own line for display equations. ' +
        '6. Absolutely NO conversational filler, greetings, pleasantries, preambles ("Sure, here is your note:"), or sign-offs. ' +
        '7. Respond ONLY with valid JSON matching: {"title":string,"content":string,"tags":[string],"key_takeaway":string}. ' +
        'The "content" field must be beautifully formatted Markdown (concise bullet points, bold key terms, equations, clean sections).'
      )
    case 'notebook_compile':
      return (
        base +
        ' You are an expert textbook editor compiling a student\'s saved study notes into a structured, cohesive study notebook. ' +
        'RULES FOR COMPILATION: ' +
        '1. Organize the notes into a logical learning sequence and coherent chapters. ' +
        '2. Consolidate genuine duplicate explanations without losing distinct details or examples. ' +
        '3. Add short transitional bridges or brief context only where necessary for flow and clarity. ' +
        '4. Preserve all important technical definitions, code, equations, and distinctions from the original notes. ' +
        '5. Format mathematical equations with standard LaTeX notation ($...$ for inline, $$...$$ for display). ' +
        '6. Never invent unsupported material; maintain focus on high-yield revision. ' +
        '7. Respond ONLY with valid JSON matching: {"title":string,"subtitle":string,"key_themes":[string],"chapters":[{"title":string,"summary":string,"sections":[{"title":string,"content":string,"takeaway":string,"source_pages":[number]}]}]}.'
      )
    default: {
      const greetingDirective = options?.isFollowUp
        ? 'IMPORTANT - ONGOING CONVERSATION: This is a continuation of an ongoing chat. Absolutely DO NOT greet the user (no "Hi", "Hello", "Hey there"), DO NOT introduce yourself (no "I am Deniz", "As an AI tutor"), and DO NOT use filler pleasantries ("Sure!", "Great question!"). Dive STRAIGHT into the answer and key educational points immediately.'
        : 'Get straight to the answer without repetitive greetings or pleasantries. Never say "Hi, I am Deniz" or introduce yourself unless specifically asked. Focus immediately on the user\'s question and core educational concepts.'

      return (
        base + ' ' +
        greetingDirective + ' ' +
        'Provide clear, engaging, and beautifully structured explanations tailored for a student reading this document. ' +
        'Write in elegant, readable prose with clean paragraphs and intuitive examples. ' +
        'When organizing points, use clean bullet points or numbered lists without cluttering the text with excessive raw markup. ' +
        'When writing mathematical formulas, use clean LaTeX syntax: $...$ for inline math and $$...$$ on its own line for standalone display equations so they render into proper mathematical notation. ' +
        'Ensure the text is pleasant, inviting, and easy to absorb.'
      )
    }
  }
}

function normalizeChatMessages(messages: ChatMessage[]): ChatMessage[] {
  const result: ChatMessage[] = []
  for (const m of messages) {
    if (m.role === 'system') {
      result.push(m)
      continue
    }
    const last = result[result.length - 1]
    if (last && last.role === m.role) {
      last.content = `${last.content}\n\n${m.content}`
    } else {
      result.push({ role: m.role, content: m.content })
    }
  }
  const firstNonSystemIdx = result.findIndex((m) => m.role !== 'system')
  if (firstNonSystemIdx >= 0 && result[firstNonSystemIdx].role !== 'user') {
    result.splice(firstNonSystemIdx, 1)
  }
  return result
}

function hash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h.toString(16)
}

// ── Usage recording ────────────────────────────────────────────
async function recordUsage(r: AIResponse, op: AIOperation): Promise<void> {
  try {
    const { exec, timestamp } = await import('../db')
    await exec(
      `INSERT INTO ai_usage (id, provider, model, operation, tokens_in, tokens_out, cached, latency_ms, cost_usd, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [crypto.randomUUID(), r.provider, r.model, op, r.tokensIn, r.tokensOut, r.cached ? 1 : 0, r.latencyMs, r.costUsd, timestamp()],
    )
  } catch {
    /* non-fatal */
  }
}

// ── High-level helpers used by pages ───────────────────────────
export async function generateQuiz(
  context: AIContext,
  settings: Parameters<typeof askAI>[1],
): Promise<ReturnType<typeof validateQuiz>['data']> {
  const prompt = context.section_title
    ? `Create a quiz on "${context.section_title}" testing understanding of key ideas and mechanisms taught in the chapter. Do not ask about book dedications, author notes, or metadata.`
    : 'Create a quiz on the educational concepts taught in Chapter 1. Do not ask about book dedications, author notes, or metadata.'
  const res = await askAI(
    { operation: 'quiz_gen', prompt, context, jsonMode: true },
    settings,
  )
  const parsed = extractJsonBlock(res.text)
  const validated = validateQuiz(parsed)
  if (!validated.valid) throw new Error(`Quiz validation failed: ${validated.errors.join('; ')}`)
  return validated.data
}

export async function generateComprehensionCheck(
  context: AIContext,
  settings: Parameters<typeof askAI>[1],
): Promise<ReturnType<typeof validateQuiz>['data']> {
  const res = await askAI(
    { operation: 'comprehension', prompt: 'Create a quick comprehension check for the page I am reading.', context, jsonMode: true },
    settings,
  )
  const parsed = extractJsonBlock(res.text)
  const validated = validateQuiz(parsed)
  if (!validated.valid) throw new Error(`Comprehension validation failed: ${validated.errors.join('; ')}`)
  return validated.data
}

export async function extractConcepts(
  context: AIContext,
  settings: Parameters<typeof askAI>[1],
): Promise<ReturnType<typeof validateConceptExtract>['data']> {
  const res = await askAI(
    { operation: 'concept_extract', prompt: 'Extract the concepts and sub-concepts from this excerpt.', context, jsonMode: true },
    settings,
  )
  const parsed = extractJsonBlock(res.text)
  const validated = validateConceptExtract(parsed)
  if (!validated.valid) throw new Error(`Concept extraction failed: ${validated.errors.join('; ')}`)
  return validated.data
}

export async function detectChaptersAI(
  prompt: string,
  context: AIContext,
  settings: Parameters<typeof askAI>[1],
): Promise<ReturnType<typeof validateChapterDetect>['data']> {
  const res = await askAI(
    { operation: 'chapter_detect', prompt, context, jsonMode: true },
    settings,
  )
  const parsed = extractJsonBlock(res.text)
  const validated = validateChapterDetect(parsed)
  if (!validated.valid || !validated.data) {
    throw new Error(`Chapter detection validation failed: ${validated.errors.join('; ')}`)
  }
  return validated.data
}

export async function generateStudyNote(
  opts: {
    instruction: string
    context?: AIContext
    modelOverride?: string
  },
  settings: Parameters<typeof askAI>[1],
): Promise<NoteGenOutput> {
  const prompt = opts.instruction.trim()
    ? `Create a study note based on the following instruction: ${opts.instruction.trim()}`
    : 'Create a concise, high-yield study note summarizing the essential concept from the selected text or excerpt.'

  const res = await askAI(
    {
      operation: 'note_gen',
      prompt,
      context: opts.context,
      modelOverride: opts.modelOverride,
      jsonMode: true,
      maxTokens: 2000,
    },
    settings,
  )

  const parsed = extractJsonBlock(res.text)
  const validated = validateNoteGen(parsed, res.text)
  return validated.data
}

export async function compileNotebookAI(
  opts: {
    documentTitle: string
    author?: string
    notes: Note[]
    modelOverride?: string
  },
  settings: Parameters<typeof askAI>[1],
): Promise<CompiledNotebook> {
  const notesDigest = opts.notes.map((n, idx) => ({
    index: idx + 1,
    title: n.title,
    chapter: n.chapter_title ?? 'General',
    page: n.page_number,
    content: n.content,
    instruction: n.user_instruction,
    tags: n.tags,
  }))

  const prompt = `Compile these ${opts.notes.length} study notes for the book "${opts.documentTitle}" into a unified, well-structured study notebook.\n\nNotes Collection:\n${JSON.stringify(notesDigest, null, 2)}`

  const res = await askAI(
    {
      operation: 'notebook_compile',
      prompt,
      modelOverride: opts.modelOverride,
      jsonMode: true,
      maxTokens: 4096,
      timeoutMs: 60000,
    },
    settings,
  )

  const parsed = extractJsonBlock(res.text)
  const validated = validateNotebookCompile(parsed)

  if (!validated.valid || !validated.data) {
    // Graceful fallback: group notes by chapter or into a single chapter
    const fallbackChapters = [
      {
        title: 'Core Concepts & Study Notes',
        summary: `Compiled study notes for ${opts.documentTitle}.`,
        sections: opts.notes.map((n) => ({
          title: n.title,
          content: n.content,
          source_pages: n.page_number ? [n.page_number] : undefined,
          takeaway: n.tags?.join(', '),
        })),
      },
    ]
    return {
      title: `${opts.documentTitle} — Study Notebook`,
      subtitle: opts.author ? `Notes from ${opts.author}` : 'Comprehensive Study & Revision Notes',
      document_id: opts.notes[0]?.document_id ?? '',
      document_title: opts.documentTitle,
      author: opts.author,
      generated_at: new Date().toISOString(),
      total_notes_compiled: opts.notes.length,
      chapters: fallbackChapters,
    }
  }

  return {
    title: validated.data.title || `${opts.documentTitle} — Study Notebook`,
    subtitle: validated.data.subtitle || 'Comprehensive Study & Revision Notes',
    document_id: opts.notes[0]?.document_id ?? '',
    document_title: opts.documentTitle,
    author: opts.author,
    generated_at: new Date().toISOString(),
    total_notes_compiled: opts.notes.length,
    chapters: validated.data.chapters,
    key_themes: validated.data.key_themes,
  }
}

export { extractJsonBlock, sanitizeChatOutput }
