// AI facade — the single entry point for application code talking to AI.
// Handles: retrieval-informed context building, model routing, caching,
// usage recording, and error handling with graceful fallbacks.

import type { AIContext, AIOperation, AIProvider, AIProviderKind, Note, CompiledNotebook, CompiledSection } from '../../types'
import { db } from './cache'
import { pickModel, estimateCost } from './router'
import { createProvider, isLocalProvider, type ChatMessage } from './providers'
import {
  extractJsonBlock,
  sanitizeChatOutput,
  validateQuiz,
  validateConceptExtract,
  validateNoteGen,
  validateNotebookCompile,
  validateSlideEdit,
  QUIZ_SCHEMA,
  COMPREHENSION_SCHEMA,
  CONCEPT_EXTRACT_SCHEMA,
  NOTE_GEN_SCHEMA,
  type NoteGenOutput,
} from './schemas'
import { TOKEN_BUDGETS, compactExcerpt, firstAndLastSlices, trimToTokens } from './budget'
import { autoSynthesizeDiagram } from '../diagramRenderer'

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
  /** JSON Schema for grammar-constrained decoding (local models especially). */
  jsonSchema?: Record<string, unknown>
  /** Streaming callback: receives each content delta as it arrives. */
  onDelta?: (chunk: string) => void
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
  // base_url and model must be part of the key: two local servers, or the
  // same server with a different model, are different clients. Keying only on
  // id + api-key prefix made switching base_url silently reuse the old client
  // (and the old answer cache) until the app was restarted.
  const key = `${provider.id}:${provider.kind}:${provider.base_url ?? ''}:${provider.model ?? ''}:${provider.api_key.slice(0, 8)}`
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
  // An explicit per-provider model wins over the tier table. Without this a
  // `custom` provider has no MODEL_REGISTRY entry, so pickModel falls back to
  // a cloud model id that a local Ollama/llama.cpp server rejects with a 400.
  const decision = pickModel(
    req.operation,
    settings.providerKind,
    req.modelOverride ?? settings.provider.model,
  )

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

  // Cache key must include provider identity and model, otherwise switching
  // between a cloud model and a local one replays the previous model's answer.
  const cacheKey = `ai:${settings.provider.id}:${decision.model}:${req.operation}:${hash([...messages.map((m) => m.content)].join('|')).slice(0, 48)}`
  const cached = await db.cache.get<string>(cacheKey)
  if (cached && !req.jsonMode) {
    const parsed = JSON.parse(cached) as AIResponse
    return { ...parsed, cached: true }
  }

  const client = await getProvider(settings.provider)

  // A CPU-only local model produces single-digit tokens per second, so a
  // cloud-sized output budget means minutes of waiting. Cap local work hard.
  // Measured on qwen2.5:3b (4-core CPU, no GPU): ~7.2 tok/s freeform but
  // ~2.7 tok/s under grammar-constrained decoding, so the timeout for
  // structured output has to be roughly double the freeform one or valid
  // JSON gets truncated mid-object.
  const isLocal = isLocalProvider(settings.provider)
  const requested = req.maxTokens ??
    (req.operation === 'quiz_gen' ? 1200 : req.operation === 'knowledge_map' ? 900 : 2400)
  const maxTokens = isLocal ? Math.min(requested, req.jsonSchema ? 1600 : 1200) : requested
  const timeoutMs = req.timeoutMs ?? (isLocal ? (req.jsonSchema ? 600000 : 300000) : undefined)

  const result = await client.chat(messages, {
    model: decision.model,
    jsonMode: req.jsonMode,
    jsonSchema: req.jsonSchema,
    onDelta: req.onDelta,
    maxTokens,
    temperature: req.operation === 'quiz_gen' ? 0.4 : 0.7,
    timeoutMs,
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
    const budget = operation === 'knowledge_map' ? TOKEN_BUDGETS.chapter : operation === 'quiz_gen' ? TOKEN_BUDGETS.quiz : TOKEN_BUDGETS.default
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
        ' You are an elite professor, cognitive educator, and master textbook author creating an exceptional, intellectually rigorous study note for a student. ' +
        'PEDAGOGICAL PHILOSOPHY: Do NOT produce a shallow, generic AI summary. Teach the concept deeply so the reader truly understands, retains, and applies the knowledge. Build from intuitive mental models toward rigorous formal definitions, technical mechanics, and practical applications.\n\n' +
        'CORE RULES FOR EXCEPTIONAL STUDY NOTES:\n' +
        '1. PEDAGOGICAL PROGRESSION:\n' +
        '   - Intuition & Context: Begin with a vivid analogy, mental model, or foundational motivation before formal mechanics.\n' +
        '   - Rigorous Definition / Principle: State the core definition, theorem, or architecture with exact terminology.\n' +
        '   - Mechanism & Step-by-Step Breakdown: Unpack how it works step-by-step (e.g. data flows, state transitions, mathematical steps).\n' +
        '   - Worked Demonstration / Concrete Example: Provide a real-world example, calculation, code walkthrough, or proof.\n' +
        '   - Common Misconceptions & Edge Cases: Explicitly warn against common pitfalls and clarify subtle distinctions.\n' +
        '2. ACTIVE LEARNING CALLOUTS: Use standard Markdown blockquotes with explicit bold labels for visual callout cards:\n' +
        '   - `> **Definition:** ...` for formal definitions, laws, or terms.\n' +
        '   - `> **Theorem:** ...` or `> **Principle:** ...` for fundamental mathematical or theoretical principles.\n' +
        '   - `> **Intuition:** ...` for memorable mental models, analogies, or geometric/practical insight.\n' +
        '   - `> **Worked Example:** ...` for step-by-step numeric demonstrations, derivations, or code traces.\n' +
        '   - `> **Warning:** ...` or `> **Common Pitfall:** ...` for frequent student misconceptions and false assumptions.\n' +
        '   - `> **Self-Assessment:** ...` for 1-2 active recall self-test questions that test true conceptual grasp.\n' +
        '   - `> **Takeaway:** ...` for the high-yield core conclusion.\n' +
        '3. DOMAIN-ADAPTIVE RIGOR:\n' +
        '   - Mathematics & Physics: Format all formulas using standard LaTeX ($...$ inline, $$...$$ display). For derivations, use multi-line steps with &= alignments. Define all variables and state assumptions.\n' +
        '   - Computer Science & Engineering: Include precise code snippets with language tags (`ts`, `py`, `sql`), computational complexity ($O(...)$), and architectural diagrams.\n' +
        '   - Academic Research: Detail empirical methodology, datasets, sample sizes, confidence intervals, control conditions, and stated limitations.\n' +
        '   - Personal Development & Philosophy: Highlight mental models, reasoning chains, counterexamples, and concrete, actionable implementation exercises.\n' +
        '4. DIAGRAMS: When the concept involves an architectural pipeline, state transition, or comparison, embed a clean, valid Mermaid block (```mermaid\\ngraph LR\\n...```) to provide scalable visual clarity.\n' +
        '5. FIDELITY & ZERO HALLUCINATION: Never invent citations, claims, or formulas. Attribute source concepts faithfully.\n' +
        '6. NO CHATBOT FILLER: Absolutely no greetings, pleasantries, preambles ("Here is your note:"), or conversational sign-offs.\n' +
        '7. OUTPUT FORMAT: Respond ONLY with valid JSON matching:\n' +
        '{"title":string,"content":string,"tags":[string],"key_takeaway":string}\n' +
        'The "content" field must be rich, beautifully structured Markdown incorporating callouts, bullet points, LaTeX math, and code/diagrams where appropriate.'
      )
    case 'notebook_compile':
      return (
        base +
        ' You are an elite academic textbook editor, cognitive science educator, and presentation designer compiling a student\'s collection of study notes into a publication-grade, cohesive study notebook deck.\n\n' +
        'COMPILATION & PEDAGOGICAL DIRECTIVES:\n' +
        '1. COHESIVE LEARNING ARCHITECTURE: Organize individual notes into a logical thematic curriculum with structured chapters and well-sequenced sections. Consolidate genuine duplicate explanations while preserving distinct examples, proofs, edge cases, and code.\n' +
        '2. INTELLECTUAL DEPTH OVER SUPERFICIAL SUMMARIES: Do not dumb down technical material. Explain difficult concepts from prerequisites through formal mechanisms to advanced applications.\n' +
        '3. STRUCTURED PROGRESSION PER SECTION:\n' +
        '   - Learning Objectives: 1-2 sharp, measurable outcomes ("objectives" array).\n' +
        '   - Content: Beautifully structured Markdown with active learning callouts:\n' +
        '     * `> **Definition:** ...` or `> **Principle:** ...`\n' +
        '     * `> **Intuition:** ...` (analogy, mental model)\n' +
        '     * `> **Worked Example:** ...` or `> **Demonstration:** ...`\n' +
        '     * `> **Warning:** ...` (common misconception or pitfall)\n' +
        '   - Self-Assessment: 1-2 active recall questions checking comprehension ("self_assessment" array).\n' +
        '   - High-Yield Takeaway: 1 crisp, authoritative sentence ("takeaway" field).\n' +
        '4. MATHEMATICAL & TECHNICAL RIGOR:\n' +
        '   - Typeset all mathematical expressions using LaTeX ($...$ inline, $$...$$ display with alignment where needed).\n' +
        '   - Include accurate code blocks with language identifiers where relevant.\n' +
        '5. MANDATORY VECTOR DIAGRAM FOR EVERY SECTION: The presentation and notebook must be 100% complete with ZERO user effort required. For EVERY single section, you MUST generate an informative, valid Mermaid flowchart string in the "diagram" field (e.g. "graph LR\\n  A[...] --> B[...]"). Visual diagrams, pipelines, taxonomies, or comparative flowcharts MUST be present on every page. Never leave "diagram" null or empty.\n' +
        '6. SLIDE LAYOUT ASSIGNMENT: Choose the layout best suited to the material:\n' +
        '   - "2-column": Ideal for concept + diagram, architecture, or deep callout card.\n' +
        '   - "hero-math": Ideal for sections centered around a major mathematical derivation or formula.\n' +
        '   - "split-card": Ideal for theoretical principles on left and practical applications/case studies on right.\n' +
        '   - "single": Ideal for concise conceptual narratives or unified case analyses.\n' +
        '7. OUTPUT FORMAT: Respond ONLY with valid JSON matching:\n' +
        '{"title":string,"subtitle":string,"key_themes":[string],"chapters":[{"title":string,"summary":string,"sections":[{"title":string,"content":string,"takeaway":string,"diagram":string|null,"layout":"2-column"|"single"|"split-card"|"hero-math","source_pages":[number],"objectives":[string],"self_assessment":[string]}]}]}.'
      )
    case 'slide_edit':
      return (
        base +
        ' You are an expert presentation designer and academic tutor editing a specific study slide inside Deniz Presentation Studio.\n\n' +
        'CRITICAL EDITING RULES:\n' +
        '1. Strictly follow the user\'s instruction while preserving or elevating the slide\'s pedagogical rigor.\n' +
        '2. Use active learning callouts where helpful (`> **Definition:**`, `> **Intuition:**`, `> **Worked Example:**`, `> **Warning:**`).\n' +
        '3. Keep slide typography crisp, authoritative, and uncluttered (maximum 3-5 high-yield points, bold key terms).\n' +
        '4. Preserve or format clean LaTeX math ($...$ inline, $$...$$ display).\n' +
        '5. Diagrams: If requested or if the concept benefits from visual flow, output a valid Mermaid flowchart/sequence diagram in "diagram" (e.g. "graph LR\\n  A --> B"). If not needed, set to null.\n' +
        '6. Layout choice: "2-column" (concept left, diagram/math right), "split-card" (principles left, applications right), "hero-math" (prominent equation breakdown), or "single".\n' +
        '7. Provide a concise 1-sentence "summary" describing the modification.\n' +
        '8. Respond ONLY with valid JSON matching:\n' +
        '{"title":string,"content":string,"takeaway":string,"diagram":string|null,"layout":"2-column"|"split-card"|"hero-math"|"single","objectives":[string],"self_assessment":[string],"summary":string}.'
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
  context: AIContext & {
    topic?: string
    questionCount?: number
    difficulty?: string
  },
  settings: Parameters<typeof askAI>[1],
): Promise<ReturnType<typeof validateQuiz>['data']> {
  const count = context.questionCount && context.questionCount > 0 ? context.questionCount : 5
  const topicName = context.topic?.trim() || context.section_title || 'Core Educational Concepts'
  const diffStr = context.difficulty && context.difficulty !== 'auto' ? ` at ${context.difficulty} difficulty` : ''

  const prompt = `Create a high-quality ${count}-question multiple-choice quiz${diffStr} testing understanding of "${topicName}".
Every question must test deep conceptual understanding, mechanisms, and application taught in the provided text.
Include exactly ${count} questions in the "questions" array.
Do not ask about dedications, author notes, publication details, or metadata.`

  const res = await askAI(
    {
      operation: 'quiz_gen',
      prompt,
      context,
      jsonMode: true,
      // Grammar-constrained decoding: without it a small local model invents
      // its own field names (observed: `answer` instead of `correct_idx`).
      jsonSchema: QUIZ_SCHEMA.jsonSchema(),
      maxTokens: Math.max(1600, count * 350),
    },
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
  const pageStr = context.page_number ? `page ${context.page_number}` : 'the current page'
  const prompt = `Create a quick 3-question active recall wake-up quiz based STRICTLY and ONLY on the content of ${pageStr}.
All 3 questions must test concepts, facts, mechanisms, and ideas presented directly on this specific page.
Do not ask questions about previous, subsequent, or other pages, and do not test trivia outside this page.`

  const res = await askAI(
    {
      operation: 'comprehension',
      prompt,
      context,
      jsonMode: true,
      jsonSchema: COMPREHENSION_SCHEMA.jsonSchema(),
      maxTokens: 1600,
    },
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
    {
      operation: 'concept_extract',
      prompt: 'Extract the concepts and sub-concepts from this excerpt.',
      context,
      jsonMode: true,
      jsonSchema: CONCEPT_EXTRACT_SCHEMA.jsonSchema(),
    },
    settings,
  )
  const parsed = extractJsonBlock(res.text)
  const validated = validateConceptExtract(parsed)
  if (!validated.valid) throw new Error(`Concept extraction failed: ${validated.errors.join('; ')}`)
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
      jsonSchema: NOTE_GEN_SCHEMA.jsonSchema(),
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

  const authorInfo = opts.author ? ` by ${opts.author}` : ''
  const prompt = `You are compiling a publication-grade, pedagogically exceptional study notebook and presentation deck for "${opts.documentTitle}"${authorInfo}.\n\n` +
    `CRITICAL SYNTHESIS DIRECTIVES:\n` +
    `1. Organize the ${opts.notes.length} study notes into a coherent thematic curriculum with clear chapters and progressive sections.\n` +
    `2. Ensure high intellectual rigor: build from prerequisites and intuitive mental models toward precise definitions, step-by-step mechanisms, and practical applications. Never produce shallow summaries.\n` +
    `3. Enrich sections with active learning callouts: '> **Definition:**', '> **Principle:**', '> **Intuition:**', '> **Worked Example:**', '> **Warning:**'.\n` +
    `4. Format mathematical expressions with standard LaTeX ($...$ inline, $$...$$ display with &= alignment).\n` +
    `5. For each section, provide 1-2 measurable 'objectives' and 1-2 'self_assessment' active recall questions.\n` +
    `6. MANDATORY VECTOR DIAGRAM FOR EVERY SECTION: The presentation deck and study notes must be 100% complete with ZERO user effort required. For EVERY section, you MUST generate an informative, valid Mermaid diagram in 'diagram' (e.g. "graph LR\\n  A[...] --> B[...]") visualizing the sequence, conceptual hierarchy, data flow, or comparative logic. NEVER leave 'diagram' null or empty.\n` +
    `7. Provide a memorable, authoritative 1-sentence 'takeaway' for each section.\n\n` +
    `Notes Collection:\n${JSON.stringify(notesDigest, null, 2)}`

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

  const fallbackChapters = [
    {
      title: 'Core Concepts & Study Notes',
      summary: `Compiled study notes for ${opts.documentTitle}.`,
      sections: opts.notes.map((n) => ({
        title: n.title,
        content: n.content,
        source_pages: n.page_number ? [n.page_number] : undefined,
        takeaway: n.tags?.join(', '),
        diagram: autoSynthesizeDiagram(n.title, n.content, n.tags?.join(', ')),
        layout: '2-column' as const,
      })),
    },
  ]

  const rawChapters = validated.valid && validated.data ? validated.data.chapters : fallbackChapters
  const completeChapters = rawChapters.map((ch) => ({
    ...ch,
    sections: ch.sections.map((sec) => ({
      ...sec,
      diagram: sec.diagram?.trim() || autoSynthesizeDiagram(sec.title, sec.content, sec.takeaway),
      layout: sec.layout || '2-column',
    })),
  }))

  return {
    title: (validated.data && validated.data.title) || `${opts.documentTitle} — Study Notebook`,
    subtitle: (validated.data && validated.data.subtitle) || (opts.author ? `Notes from ${opts.author}` : 'Comprehensive Study & Revision Notes'),
    document_id: opts.notes[0]?.document_id ?? '',
    document_title: opts.documentTitle,
    author: opts.author,
    generated_at: new Date().toISOString(),
    total_notes_compiled: opts.notes.length,
    chapters: completeChapters,
    key_themes: validated.data?.key_themes,
  }
}

export async function editSlideAI(
  slide: CompiledSection,
  instruction: string,
  context: {
    documentTitle: string
    chapterTitle?: string
    slideIndex: number
    totalSlides: number
    modelOverride?: string
  },
  settings: Parameters<typeof askAI>[1],
): Promise<{ updatedSection: CompiledSection; summary: string }> {
  const currentSlidePayload = {
    title: slide.title,
    content: slide.content,
    takeaway: slide.takeaway ?? '',
    diagram: slide.diagram ?? null,
    layout: slide.layout ?? '2-column',
    objectives: slide.objectives ?? [],
    self_assessment: slide.self_assessment ?? [],
  }

  const prompt = `Current Slide (Slide ${context.slideIndex} of ${context.totalSlides}) from "${context.documentTitle}" (${context.chapterTitle || 'General'}):\n${JSON.stringify(currentSlidePayload, null, 2)}\n\nUser Instruction for this slide:\n${instruction}`

  const res = await askAI(
    {
      operation: 'slide_edit',
      prompt,
      modelOverride: context.modelOverride,
      jsonMode: true,
      maxTokens: 2048,
      timeoutMs: 35000,
    },
    settings,
  )

  const parsed = extractJsonBlock(res.text)
  const validated = validateSlideEdit(parsed)

  if (!validated.valid || !validated.data) {
    return {
      updatedSection: slide,
      summary: 'Could not apply AI edit. Keeping current slide content.',
    }
  }

  const updatedSection: CompiledSection = {
    ...slide,
    title: validated.data.title,
    content: validated.data.content,
    takeaway: validated.data.takeaway ?? slide.takeaway,
    diagram: validated.data.diagram !== undefined ? (validated.data.diagram || undefined) : slide.diagram,
    layout: validated.data.layout ?? slide.layout ?? '2-column',
    objectives: validated.data.objectives ?? slide.objectives,
    self_assessment: validated.data.self_assessment ?? slide.self_assessment,
  }

  return {
    updatedSection,
    summary: validated.data.summary || 'Slide updated successfully.',
  }
}

export { extractJsonBlock, sanitizeChatOutput }
