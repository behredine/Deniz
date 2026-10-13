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
  if (ctx.selected_text) {
    if (ctx.section_title) parts.push(`[Current section: ${ctx.section_title}]`)
    if (ctx.page_number) parts.push(`[Current page: ${ctx.page_number}]`)
    // Selection Q&A is deliberately excerpt-only: selected text plus one
    // short neighboring sentence, never a full page or chapter.
    const selected = compactExcerpt(ctx.selected_text, TOKEN_BUDGETS.selection)
    const surrounding = ctx.chunks?.find((chunk) => !chunk.includes(selected.slice(0, 40))) ?? ''
    parts.push(`[Selected text from document]\n${selected}`)
    if (surrounding) parts.push(`[Nearby context]\n${compactExcerpt(surrounding, TOKEN_BUDGETS.selectionContext)}`)
  } else if (ctx.chunks && ctx.chunks.length) {
    // When no text is selected, do NOT constrain the prompt to [Current page: X].
    // Provide document excerpts strictly as background reference if relevant to the question.
    if (ctx.section_title) parts.push(`[Section: ${ctx.section_title}]`)
    const joined = ctx.chunks.slice(0, operation === 'quiz_gen' ? 4 : 8).join('\n\n')
    const budget = operation === 'knowledge_map' ? TOKEN_BUDGETS.chapter : operation === 'quiz_gen' ? TOKEN_BUDGETS.quiz : TOKEN_BUDGETS.default
    parts.push(`[Document reference excerpts (consult only if relevant to user's question)]\n${operation === 'knowledge_map' ? firstAndLastSlices(joined, budget) : trimToTokens(joined, budget)}`)
  }
  return parts.join('\n\n')
}

function buildSystemPrompt(op: AIOperation, options?: { isFollowUp?: boolean }): string {
  const base =
    'You are Deniz, an expert AI tutor and academic mentor with deep mastery across scientific, technical, and humanities disciplines. ' +
    'You explain concepts with exceptional pedagogical clarity, vivid mental models, and intuitive rigor.'
  switch (op) {
    case 'quiz_gen':
      return (
        base +
        ' You are an elite cognitive assessment designer creating high-yield active recall quizzes for deep concept mastery.\n\n' +
        'PEDAGOGICAL DIRECTIVES (CONCEPT MASTERY OVER VERBATIM RECALL):\n' +
        '1. NO COPY-PASTING FROM THE TEXT: Absolutely do NOT generate superficial, copy-pasted, or fill-in-the-blank questions based on verbatim sentence phrasing. Avoid testing rote text recall.\n' +
        '2. TEST CAUSAL MECHANISMS & UNDERSTANDING: Formulate questions that test whether the learner understands HOW and WHY the concepts work, their mental models, trade-offs, consequences, and fundamental logic.\n' +
        '3. CREATIVE SCENARIOS & APPLIED PROBLEM-SOLVING: You may introduce realistic practical scenarios, code snippets, "what-if" dilemmas, debugging cases, or concrete applications beyond the exact wording of the book to help the student truly master the concepts.\n' +
        '4. STRICT CURRICULUM TOPIC ADHERENCE: While questions should test deep applied understanding and not be confined to copy-pasting the book, every question MUST stay strictly centered on the specific topic and educational concepts being studied. Do NOT stray into unrelated topics unless explicitly asked.\n' +
        '5. PLAUSIBLE DISTRACTORS: Craft 4 believable options. Incorrect choices (distractors) must represent authentic student misconceptions, subtle logical pitfalls, or common reasoning errors.\n' +
        '6. ILLUMINATING EXPLANATIONS: Provide a clear explanation for each question explaining the core principle and why the correct option is right.\n' +
        '7. NEVER test metadata, author dedications, publisher notes, copyright, preface remarks, or book trivia.\n\n' +
        'Respond ONLY with JSON matching: {"title":string,"difficulty":string,"questions":[{"question":string,"options":[string × 4],"correct_idx":number 0-3,"explanation":string,"concept":string}]}.\n' +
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
        ' You are creating a quick 3-question active recall check to verify true conceptual understanding.\n\n' +
        'RULES:\n' +
        '1. Do NOT copy-paste sentences or test trivial surface wording from the page.\n' +
        '2. Test conceptual understanding, causal mechanisms, and practical reasoning of the ideas on this page.\n' +
        '3. Stay strictly focused on the subject matter covered on this page.\n' +
        '4. Each question must have 4 plausible options with one clear correct answer and an insightful explanation.\n\n' +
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
        ' You are an expert cognitive educator and master study coach creating a high-yield, memorable study note for a student.\n\n' +
        'PEDAGOGICAL PHILOSOPHY (COGNITIVE ANCHORING):\n' +
        '- A great study note is NOT a summary, transcript, or copy-paste of what was read. Do NOT repeat or regurgitate the source text.\n' +
        '- Its purpose is to be a powerful COGNITIVE ANCHOR: something special that triggers instant, durable recall ("What was this really about, why does it matter, and how do I use it?").\n' +
        '- Keep the note LEAN, SHARP, AND HIGH-YIELD. Absolutely DO NOT make it bulky or a wall of text.\n\n' +
        'CORE STRUCTURE & PRINCIPLES (ADAPTIVE & NON-DETERMINISTIC):\n' +
        '1. THE INTUITIVE ANALOGY (Mandatory Memory Hook):\n' +
        '   Open with a vivid, relatable mental model or real-world analogy that makes the abstract concept stick effortlessly in memory (e.g. for closures: a function carrying an invisible backpack of variables; for promises: a restaurant pager buzzer; for event loop: a single-chef kitchen queue).\n' +
        '2. THE MECHANISM (Under the Hood):\n' +
        '   In 2-4 punchy, clear bullet points, explain how the mechanism actually functions mechanically or theoretically. Use bold keywords.\n' +
        '3. MICRO-DEMONSTRATION (Domain-Adaptive):\n' +
        '   - If code / programming: Provide a clean, minimal 3-6 line code snippet showing the core mechanism with concise inline comments. (Do not paste bloated boilerplate).\n' +
        '   - If mathematics / physics: Provide the core formula formatted in LaTeX ($...$ inline, $$...$$ display) with brief intuitive explanation of variables.\n' +
        '   - If humanities / business / conceptual: Provide a concrete 1-2 sentence scenario or practical rule of thumb.\n' +
        '4. THE SUBTLE "GOTCHA" / PITFALL:\n' +
        '   Highlight the #1 subtle trap, common misconception, or edge case that students get wrong.\n' +
        '5. DIAGRAMS ARE STRICTLY SELECTIVE, NOT MANDATORY:\n' +
        '   Do NOT embed Mermaid flowcharts unless the concept is an authentic multi-stage system architecture or state machine that cannot be understood in text. For 90%+ of concepts (language features, variables, principles, prose), DO NOT include a diagram. Never invent distorted or arbitrary flowcharts.\n' +
        '6. NO CHATBOT FILLER: No pleasantries, no greetings, no preambles ("Here is your note:").\n\n' +
        'OUTPUT FORMAT: Respond ONLY with valid JSON matching:\n' +
        '{"title":string,"content":string,"tags":[string],"key_takeaway":string}\n' +
        'The "content" field should be beautifully structured Markdown with clean spacing and blockquotes (`> 💡 **Analogy:** ...`, `> ⚠️ **Common Pitfall:** ...`).\n' +
        'The "key_takeaway" must be one crisp, high-yield sentence that crystallizes the core lesson forever.'
      )
    case 'notebook_compile':
      return (
        base +
        ' You are an elite textbook editor and slide deck designer compiling study notes into a publication-grade study deck.\n\n' +
        'DECK ARCHITECTURE & DIRECTIVES:\n' +
        '1. COHESIVE CURRICULUM: Group notes into thematic chapters and sequenced slide sections. Synthesize duplicate explanations while preserving distinct examples, proofs, and code.\n' +
        '2. PUNCHY, HIGH-YIELD CONTENT: Slide content must be crisp, memorable, and uncluttered. Avoid bulky walls of text. Preserve intuitive analogies and clear micro-examples.\n' +
        '3. DIAGRAMS ARE STRICTLY SELECTIVE (NOT DETERMINISTIC):\n' +
        '   - Diagrams must NOT be forced on every slide. Most topics (e.g. JavaScript syntax, language features, principles, qualitative ideas) do NOT need a diagram.\n' +
        '   - Set "diagram" to null for any section that does not have an authentic structural architecture.\n' +
        '   - ONLY generate a valid Mermaid diagram string if the concept genuinely represents a multi-stage system pipeline, lifecycle, or state machine (e.g. Browser Event Loop, React reconciliation, compiler phases). Never invent artificial or distorted flowcharts.\n' +
        '4. SLIDE LAYOUT CHOICE:\n' +
        '   - "single": Best for focused conceptual slides, analogies with code snippets, or unified explanations (standard default when diagram is null).\n' +
        '   - "2-column": Use when there is an authentic system diagram for the right column.\n' +
        '   - "split-card": Use when there is a strong split between theory on the left and practical code/example on the right.\n' +
        '   - "hero-math": Use for mathematical proofs or major equation breakdowns.\n' +
        '5. SECTION FORMAT:\n' +
        '   - "objectives": 1-2 sharp learning outcomes.\n' +
        '   - "content": Clean, readable Markdown with active callouts (`> **Analogy:** ...`, `> **Mechanism:** ...`, `> **Pitfall:** ...`, code blocks).\n' +
        '   - "self_assessment": 1-2 active recall questions.\n' +
        '   - "takeaway": 1 crisp, authoritative sentence.\n' +
        '   - "diagram": string (Mermaid) or null.\n' +
        '   - "layout": "single" | "2-column" | "split-card" | "hero-math".\n\n' +
        'OUTPUT FORMAT: Respond ONLY with valid JSON matching:\n' +
        '{"title":string,"subtitle":string,"key_themes":[string],"chapters":[{"title":string,"summary":string,"sections":[{"title":string,"content":string,"takeaway":string,"diagram":string|null,"layout":"single"|"2-column"|"split-card"|"hero-math","source_pages":[number],"objectives":[string],"self_assessment":[string]}]}]}.'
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
        greetingDirective + '\n\n' +
        'CRITICAL TUTORING & SCOPING DIRECTIVES:\n' +
        '1. NATURAL & AUTHORITATIVE GENERAL ANSWERS:\n' +
        '   - When asked a question, answer it directly, fully, and knowledgeably as a world-class tutor and domain expert.\n' +
        '   - NEVER preface or qualify your answers with disclaimers such as "Based on the book...", "According to the text...", "The book does not state...", "This is not mentioned in the book...", or "The provided document does not mention...".\n' +
        '   - Avoid robotic or defensive hedging. Answer general questions fully using your broad educational knowledge. Provide rich, intuitive explanations with real-world context, analogies, and practical examples.\n' +
        '2. CONTEXT SCOPING RULES:\n' +
        '   - When [Selected text from document] is provided, focus primarily on analyzing, unpacking, and explaining that specific passage.\n' +
        '   - When NO text is selected from the page, answer the question generally and comprehensively without assuming or claiming that the question is limited to the current page. Weave in document background context smoothly when relevant, without clinical citations or disclaimers.\n\n' +
        'Provide clear, engaging, and beautifully structured explanations tailored for the student. ' +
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

  const prompt = `Create a high-yield ${count}-question multiple-choice quiz${diffStr} designed to help the student master "${topicName}".
Every question must evaluate deep conceptual understanding, causal mechanisms, and practical application.
Use realistic scenarios, problem-solving dilemmas, or applied cases that test mastery of "${topicName}" without verbatim text copy-pasting.
Keep all questions strictly focused on the topic "${topicName}".
Include exactly ${count} questions in the "questions" array.
Do not ask about author metadata, dedications, or publisher notes.`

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
  const prompt = `Create a 3-question active recall check testing conceptual mastery of the key ideas introduced on ${pageStr}.
Evaluate whether the student understands how and why the core mechanisms work, rather than testing verbatim sentence memorization.
Keep all 3 questions strictly focused on the concepts of ${pageStr}.`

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
    `6. DIAGRAMS ARE STRICTLY SELECTIVE (NOT MANDATORY): Only include a diagram in 'diagram' if the section genuinely represents a multi-stage system architecture, data flow, pipeline, or state machine (e.g. "graph TD\\n  A[...] --> B[...]"). For general concepts, programming language features, syntax, mathematical derivations, or prose principles, set 'diagram' to null. Never force or invent artificial diagrams.\n` +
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
      sections: opts.notes.map((n) => {
        const hasCode = /```(?:js|javascript|ts|typescript|py|python|html|css|sql|json|[a-z]+)\b/i.test(n.content || '')
        return {
          title: n.title,
          content: n.content,
          source_pages: n.page_number ? [n.page_number] : undefined,
          takeaway: n.tags?.join(', '),
          diagram: undefined,
          layout: (hasCode ? 'split-card' : 'single') as 'split-card' | 'single',
        }
      }),
    },
  ]

  const rawChapters = validated.valid && validated.data ? validated.data.chapters : fallbackChapters
  const completeChapters = rawChapters.map((ch) => ({
    ...ch,
    sections: ch.sections.map((sec) => {
      const diagram = sec.diagram && sec.diagram.trim() ? sec.diagram.trim() : undefined
      const hasCode = /```(?:js|javascript|ts|typescript|py|python|html|css|sql|json|[a-z]+)\b/i.test(sec.content || '')
      const defaultLayout = diagram ? '2-column' : hasCode ? 'split-card' : 'single'
      return {
        ...sec,
        diagram,
        layout: sec.layout || defaultLayout,
      }
    }),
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
