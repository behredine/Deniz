// AI facade — the single entry point for application code talking to AI.
// Handles: retrieval-informed context building, model routing, caching,
// usage recording, and error handling with graceful fallbacks.

import type { AIContext, AIOperation, AIProvider, AIProviderKind } from '../../types'
import { db } from './cache'
import { pickModel, estimateCost } from './router'
import { createProvider, type ChatMessage } from './providers'
import { extractJsonBlock, sanitizeChatOutput, validateQuiz, validateConceptExtract, validateChapterDetect } from './schemas'

export interface AIRequest {
  operation: AIOperation
  prompt: string
  context?: AIContext
  providerOverrideId?: string
  modelOverride?: string
  jsonMode?: boolean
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

  // Build minimal context.
  const contextText = buildContextText(req.context)
  const systemPrompt = buildSystemPrompt(req.operation)

  const messages: ChatMessage[] = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: `${contextText ? contextText + '\n\n---\n\n' : ''}${req.prompt}` },
  ]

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
    maxTokens: 4000,
    temperature: req.operation === 'quiz_gen' ? 0.4 : 0.7,
  })

  const cost = estimateCost(result.tokensIn, result.tokensOut, result.model)
  const response: AIResponse = {
    text: result.text,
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
function buildContextText(ctx?: AIContext): string {
  if (!ctx) return ''
  const parts: string[] = []
  if (ctx.section_title) parts.push(`[Current section: ${ctx.section_title}]`)
  if (ctx.page_number) parts.push(`[Current page: ${ctx.page_number}]`)
  if (ctx.selected_text) parts.push(`[Selected text]\n${ctx.selected_text.slice(0, 3000)}`)
  if (ctx.chunks && ctx.chunks.length) {
    const joined = ctx.chunks.slice(0, 6).join('\n\n')
    parts.push(`[Relevant document excerpts]\n${joined.slice(0, 10000)}`)
  }
  return parts.join('\n\n')
}

function buildSystemPrompt(op: AIOperation): string {
  const base =
    'You are Deniz, an AI tutor embedded in a learning environment. ' +
    'You help the reader understand their document deeply. Be precise and honest; ' +
    'admit when context is insufficient rather than guessing. Match the tone of the material.'
  switch (op) {
    case 'quiz_gen':
      return (
        base +
        ' Generate a multiple-choice quiz that tests understanding, not trivia. ' +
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
        'Extract all chapters of the book and for each chapter extract its subtopics from the provided document text, Table of Contents, and excerpts. ' +
        'For each subtopic, provide a short and precise explanation based strictly on the material given in the book, along with 2-3 key points. ' +
        'Respond ONLY with valid JSON matching: {"chapters":[{"chapter_number":string|number,"title":string,"start_page":number,"end_page":number,"subtopics":[{"title":string,"start_page":number,"explanation":string,"key_points":[string]}]}]}.'
      )
    case 'notebook':
      return (
        base +
        ' You are helping assemble a personalized study notebook from structured learning data. ' +
        'Use the provided data. Focus most attention on weak concepts per the learning history.'
      )
    case 'classify':
      return base + ' Classify the following input concisely.'
    default:
      return base
  }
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
  const res = await askAI(
    { operation: 'quiz_gen', prompt: 'Create a quiz from the following document content.', context, jsonMode: true },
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

export { sanitizeChatOutput }
