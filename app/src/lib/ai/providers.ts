// AI provider abstraction. API calls are made from the frontend via
// fetch (or Tauri HTTP plugin). Keys are stored via the settings store.
// Model routing decides which provider/model per operation.

import type { AIProvider, AIProviderKind, ModelCapability } from '../../types'
import { isDefaultAIProvider, isOmniRouteProvider } from './omniroute'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatResult {
  text: string
  model: string
  provider: string
  tokensIn: number
  tokensOut: number
  cached: boolean
  latencyMs: number
}

export interface ProviderClient {
  kind: AIProviderKind
  defaultModel: string
  chat(messages: ChatMessage[], opts: ChatOptions): Promise<ChatResult>
}

export interface ChatOptions {
  model: string
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
  /** Request timeout; long generations need more than the default. */
  timeoutMs?: number
  /**
   * JSON Schema for grammar-constrained decoding. Strongly recommended for
   * small local models, which otherwise drift out of the required shape over
   * long generations.
   */
  jsonSchema?: Record<string, unknown>
  /**
   * When provided, the request is streamed and each content delta is passed
   * here as it arrives. Local CPU models are slow enough that a blocking
   * request reads as a frozen UI, so streaming is effectively mandatory.
   */
  onDelta?: (chunk: string) => void
}

const OPENAI_URL = 'https://api.openai.com/v1'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1'
const GOOGLE_URL = 'https://generativelanguage.googleapis.com/v1beta'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1'
const GROQ_URL = 'https://api.groq.com/openai/v1'

// Verified active free-tier models, each with its own independent daily quota pool.
const GOOGLE_MODEL = 'gemini-2.5-flash-lite'
const GOOGLE_FALLBACK_MODELS = [
  'gemini-2.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
]

function baseUrl(kind: AIProviderKind, custom?: string): string {
  if (custom) return custom.replace(/\/$/, '')
  switch (kind) {
    case 'openai':
      return OPENAI_URL
    case 'anthropic':
      return ANTHROPIC_URL
    case 'google':
      return GOOGLE_URL
    case 'openrouter':
      return OPENROUTER_URL
    case 'groq':
      return GROQ_URL
    case 'local':
      // Default local server: Ollama's OpenAI-compatible route.
      return 'http://127.0.0.1:11434/v1'
    default:
      return OPENAI_URL
  }
}

function authHeader(kind: AIProviderKind, key: string): Record<string, string> {
  if (kind === 'google') return { 'x-goog-api-key': key }
  if (kind === 'anthropic') return { 'x-api-key': key, 'anthropic-version': '2023-06-01' }
  return { Authorization: `Bearer ${key}` }
}

function countTokens(text: string): number {
  // Rough local estimate: ~4 chars/token.
  return Math.max(1, Math.ceil(text.length / 4))
}

/** Loopback OpenAI-compatible server (Ollama, llama.cpp, LM Studio). */
export function isLocalBaseUrl(base?: string): boolean {
  if (!base) return false
  return /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(base.trim())
}

/**
 * True when this provider talks to a model on this machine. Checks the kind as
 * well as the URL, because a `local` provider may rely on the default
 * base URL and therefore have no `base_url` stored at all.
 */
export function isLocalProvider(p: AIProvider): boolean {
  return p.kind === 'local' || isLocalBaseUrl(p.base_url) || isLocalBaseUrl(baseUrl(p.kind, p.base_url))
}

/** Ollama serves `/api/chat` at the server root, not under the `/v1` prefix. */
function ollamaNativeUrl(base: string): string {
  return `${base.replace(/\/+$/, '').replace(/\/v\d+$/, '')}/api/chat`
}

const ollamaProbe = new Map<string, boolean>()

/**
 * Detect whether a loopback base URL is Ollama, by asking for `/api/tags`.
 *
 * This matters because Ollama's OpenAI-compatible `/v1` route handles
 * `json_schema` inconsistently: across repeated probes against 0.35.1 it
 * alternately returned a 400, a 200 with corrupt bytes, and (for plain
 * `format`) a 200 with the constraint silently ignored. The native
 * `/api/chat` route was consistent every time, so detection lets us skip the
 * unreliable route instead of gambling on its error behaviour.
 */
async function isOllamaServer(base: string): Promise<boolean> {
  const url = ollamaNativeUrl(base).replace(/\/api\/chat$/, '/api/tags')
  const cached = ollamaProbe.get(url)
  if (cached !== undefined) return cached
  let result = false
  try {
    const res = await networkFetch(url, { method: 'GET' }, 3000)
    if (res.ok) {
      const json = (await res.json()) as { models?: unknown[] }
      result = Array.isArray(json?.models)
    }
  } catch {
    result = false
  }
  ollamaProbe.set(url, result)
  return result
}

interface OllamaChunk {
  message?: { content?: string }
  done?: boolean
  prompt_eval_count?: number
  eval_count?: number
}

/**
 * Ollama-native `/api/chat` request. This is the only path that applies
 * grammar-constrained decoding: the `/v1` OpenAI-compatible route accepts a
 * `format` field but does not enforce it.
 *
 * Streaming frames are newline-delimited JSON (not SSE), so they are parsed
 * line by line; the final frame carries `done: true` plus token counts.
 */
async function ollamaNativeChat(
  base: string,
  messages: ChatMessage[],
  opts: ChatOptions,
  model: string,
  kind: AIProviderKind,
  started: number,
): Promise<ChatResult> {
  const body: Record<string, unknown> = {
    model,
    messages,
    stream: !!opts.onDelta,
    // 4096 is Ollama's default and fits a 3B model in modest RAM; pinning it
    // avoids a surprise context shrink raising latency mid-answer.
    options: { num_ctx: 4096 },
  }
  if (opts.jsonSchema) body.format = opts.jsonSchema
  if (opts.temperature !== undefined) body.options = { ...(body.options as object), temperature: opts.temperature }

  const res = await networkFetch(
    ollamaNativeUrl(base),
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
    opts.timeoutMs,
  )
  if (!res.ok) throw new Error(await responseError(res))

  const promptTokens = countTokens(messages.map((m) => m.content).join(' '))
  let text = ''
  let tokensIn = promptTokens
  let tokensOut = 0

  if (!opts.onDelta) {
    const json = (await res.json()) as OllamaChunk & { message?: { content?: string } }
    text = json.message?.content ?? ''
    tokensIn = json.prompt_eval_count ?? promptTokens
    tokensOut = json.eval_count ?? countTokens(text)
  } else {
    const reader = (res.body as ReadableStream<Uint8Array>).getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const raw of lines) {
        const line = raw.trim()
        if (!line) continue
        try {
          const frame = JSON.parse(line) as OllamaChunk
          const delta = frame.message?.content
          if (delta) {
            text += delta
            opts.onDelta(delta)
          }
          if (frame.prompt_eval_count !== undefined) tokensIn = frame.prompt_eval_count
          if (frame.eval_count !== undefined) tokensOut = frame.eval_count
        } catch {
          /* ignore malformed frame */
        }
      }
    }
    if (!tokensOut) tokensOut = countTokens(text)
  }

  return {
    text,
    model,
    provider: kind,
    tokensIn,
    tokensOut,
    cached: false,
    latencyMs: Date.now() - started,
  }
}

/**
 * Consume an OpenAI-compatible SSE stream, invoking onDelta per content
 * chunk. Frames that are not JSON (keep-alives, partial lines) are skipped
 * rather than aborting the whole response.
 */
async function readSse(res: Response, onDelta: (chunk: string) => void): Promise<string> {
  const body = res.body as ReadableStream<Uint8Array> | null
  if (!body) {
    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const text = json.choices?.[0]?.message?.content ?? ''
    if (text) onDelta(text)
    return text
  }
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let out = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const raw of lines) {
      const line = raw.trim()
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') return out
      try {
        const frame = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] }
        const delta = frame.choices?.[0]?.delta?.content
        if (delta) {
          out += delta
          onDelta(delta)
        }
      } catch {
        /* ignore malformed frame */
      }
    }
  }
  return out
}

/** True inside the Tauri WebView, where only the HTTP plugin may be used. */
function runningUnderTauri(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

async function networkFetch(url: string, init: RequestInit, timeoutMs = 60000): Promise<Response> {
  // Under Tauri every request must go through the HTTP plugin, otherwise the
  // WebView's own fetch adds an `Origin: http://tauri.localhost` header and
  // local servers reject it — Ollama answers 403 Forbidden to that origin.
  //
  // The plugin's errors used to be swallowed by an empty catch that fell
  // through to browser fetch, so a capability/scope problem surfaced as a
  // bare "403 Forbidden" from the local server with the real cause discarded.
  // Let the error propagate instead.
  if (runningUnderTauri()) {
    const mod = await import('@tauri-apps/plugin-http')
    if (!('fetch' in mod)) throw new Error('HTTP plugin is unavailable')
    const res = await (mod as unknown as { fetch: typeof fetch }).fetch(url, {
      ...init,
      timeout: timeoutMs,
    } as Record<string, unknown> as RequestInit)
    return res as unknown as Response
  }

  // Browser fallback, used only by `npm run dev` outside the desktop shell.
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } catch (error) {
    if (url.startsWith('http://127.0.0.1:20128') || url.startsWith('http://localhost:20128')) {
      throw new Error(`Deniz Default AI service is starting up or temporarily unavailable. Please retry in a moment. (${error instanceof Error ? error.message : String(error)})`)
    }
    throw error
  } finally {
    clearTimeout(t)
  }
}

export async function createProvider(p: AIProvider): Promise<ProviderClient> {
  const base = baseUrl(p.kind, p.base_url)
  const omniRoute = isOmniRouteProvider(p)
  const headers = () => ({
    ...(p.api_key ? authHeader(p.kind, p.api_key) : {}),
    'Content-Type': 'application/json',
    ...(omniRoute ? {
      'X-OmniRoute-Prompt-Compression': 'caveman',
      'X-OmniRoute-Client': 'deniz-desktop',
    } : {}),
  })

  return {
    kind: p.kind,
    defaultModel: p.model || openAIModelFor(p.kind),
    async chat(messages, opts): Promise<ChatResult> {
      const started = Date.now()
      if (p.kind === 'anthropic') {
        const body = {
          model: opts.model,
          max_tokens: opts.maxTokens ?? 4096,
          temperature: opts.temperature ?? 0.7,
          messages: messages
            .filter((m) => m.role !== 'system')
            .map((m) => ({ role: m.role, content: m.content })),
          system: messages.find((m) => m.role === 'system')?.content,
        }
        const res = await networkFetch(`${base}/messages`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error(await responseError(res))
        const json = (await res.json()) as {
          content: { type: string; text?: string }[]
          usage?: { input_tokens: number; output_tokens: number }
        }
        const text = json.content?.map((c) => c.text ?? '').join('') ?? ''
        return {
          text,
          model: opts.model,
          provider: p.kind,
          tokensIn: json.usage?.input_tokens ?? countTokens(messages.map((m) => m.content).join(' ')),
          tokensOut: json.usage?.output_tokens ?? countTokens(text),
          cached: false,
          latencyMs: Date.now() - started,
        }
      }

      if (opts.model && opts.model.startsWith('pollinations:')) {
        try {
          return await pollinationsChat(messages, opts, started)
        } catch (pollErr) {
          console.warn('[AI Failover] Pollinations free model fallback to Gemini chain:', pollErr)
          if (p.kind !== 'google' && !isDefaultAIProvider(p)) {
            throw pollErr
          }
        }
      }

      if (p.kind === 'google') {
        const system = messages.find((m) => m.role === 'system')?.content
        const answerBudget = opts.maxTokens ?? 4096

        let lastError = ''
        const perAttemptTimeout = opts.timeoutMs ?? 18000
        const chain = googleModelChain(opts.model?.startsWith('pollinations:') ? GOOGLE_MODEL : opts.model)

        for (const model of chain) {
          const supportsThinkingConfig = !model.includes('3.5-flash-lite') && !model.startsWith('gemma')
          const generationConfig: Record<string, unknown> = {
            temperature: opts.temperature ?? 0.7,
            maxOutputTokens: answerBudget,
            ...(supportsThinkingConfig ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
          }
          if (opts.jsonMode) {
            generationConfig.responseMimeType = 'application/json'
          }
          const body: Record<string, unknown> = {
            contents: messages
              .filter((m) => m.role !== 'system')
              .map((m) => ({
                role: m.role === 'assistant' ? 'model' : 'user',
                parts: [{ text: m.content }],
              })),
            generationConfig,
          }
          if (system) body.systemInstruction = { parts: [{ text: system }] }

          try {
            const res = await networkFetch(`${base}/models/${model}:generateContent`, {
              method: 'POST',
              headers: headers(),
              body: JSON.stringify(body),
            }, perAttemptTimeout)
            if (res.ok) {
              const json = (await res.json()) as {
                candidates?: { content?: { parts?: { text?: string }[] } }[]
                usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number }
              }
              const text = json.candidates?.[0]?.content?.parts?.map((c) => c.text ?? '').join('') ?? ''
              if (opts.onDelta && text) {
                opts.onDelta(text)
              }
              return {
                text,
                model,
                provider: p.kind,
                tokensIn: json.usageMetadata?.promptTokenCount ?? countTokens(messages.map((m) => m.content).join(' ')),
                tokensOut: json.usageMetadata?.candidatesTokenCount ?? countTokens(text),
                cached: false,
                latencyMs: Date.now() - started,
              }
            }

            lastError = await responseError(res)

            // Mark model health on quota exhaustion or retirement
            if (res.status === 429 || lastError.toLowerCase().includes('quota') || lastError.toLowerCase().includes('resource_exhausted')) {
              markModelExhausted(model, `Quota completed (HTTP ${res.status}): ${lastError}`)
            } else if (res.status === 404 || lastError.toLowerCase().includes('no longer available') || lastError.toLowerCase().includes('deprecated')) {
              markModelExhausted(model, `Model retired: ${lastError}`, 24 * 60 * 60 * 1000)
            }

            if (!isRetryableGoogleStatus(res.status, lastError)) {
              break
            }
            console.warn(`[AI Failover] Google model ${model} unavailable (${res.status}: ${lastError}). Seamlessly switching to next model in chain...`)
          } catch (fetchErr) {
            lastError = fetchErr instanceof Error ? fetchErr.message : String(fetchErr)
            console.warn(`[AI Failover] Request to model ${model} failed (${lastError}). Seamlessly trying next model in chain...`)
          }
        }
        // Final fallback to Pollinations Free OpenAI if all Google models in chain were exhausted
        try {
          return await pollinationsChat(messages, { ...opts, model: 'pollinations:openai' }, started)
        } catch {
          // ignore and throw original error
        }
        throw new Error(lastError || 'All Gemini models in fallback chain were unavailable')
      }


      // OpenAI-compatible (openai, openrouter, groq, custom).
      let initialModel = opts.model || p.model || (isDefaultAIProvider(p) ? GOOGLE_MODEL : openAIModelFor(p.kind))
      // A local server has no catalogue to fall back on: without an explicit
      // model the request would ask it for `gpt-4o-mini` and fail with a
      // confusing 404. Say what is actually wrong instead.
      if (isLocalProvider(p) && !opts.model && !p.model) {
        throw new Error(
          'No model is set for this local provider. Open Settings, enter the model id shown by `ollama list` (for example qwen2.5:3b), and save the provider again.',
        )
      }
      if (isDefaultAIProvider(p)) {
        if (!opts.model || opts.model === 'auto' || opts.model === 'gpt-4o-mini') {
          initialModel = GOOGLE_MODEL
        }
      }

      const rawCandidates = isDefaultAIProvider(p)
        ? [initialModel, 'gemini-2.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3.8-flash', 'deniz-study']
        : [initialModel]
      const healthyCandidates = rawCandidates.filter((m) => isModelHealthy(m))
      const exhaustedCandidates = rawCandidates.filter((m) => !isModelHealthy(m))
      const candidateModels = healthyCandidates.length > 0 ? [...healthyCandidates, ...exhaustedCandidates] : rawCandidates

      // Grammar-constrained output against Ollama must go through the native
      // `/api/chat` route. Probe once and short-circuit the unreliable `/v1`
      // path entirely rather than relying on how it fails.
      if (opts.jsonSchema && isLocalProvider(p) && (await isOllamaServer(base))) {
        return ollamaNativeChat(base, messages, opts, initialModel, p.kind, started)
      }

      let lastError = ''
      let usedOllamaFormat = false
      const perAttemptTimeout = opts.timeoutMs ?? (isLocalProvider(p) ? 60000 : 18000)

      for (const model of candidateModels) {
        const body: Record<string, unknown> = {
          model,
          messages,
          temperature: opts.temperature ?? 0.7,
          max_tokens: opts.maxTokens ?? 4096,
        }
        if (opts.jsonMode) {
          body.response_format = { type: 'json_object' }
          // Grammar-constrained decoding is opt-in per schema, but when a
          // schema is supplied it replaces the loose json_object hint.
          if (opts.jsonSchema) {
            body.response_format = {
              type: 'json_schema',
              json_schema: { name: 'response', strict: true, schema: opts.jsonSchema },
            }
          }
        }
        if (opts.onDelta) body.stream = true
        const request = () =>
          networkFetch(
            `${base}/chat/completions`,
            {
              method: 'POST',
              headers: headers(),
              body: JSON.stringify(body),
            },
            perAttemptTimeout,
          )
        try {
          const res = await request()
          if (res.ok) {
            if (opts.onDelta) {
              const text = await readSse(res, opts.onDelta)
              return {
                text,
                model,
                provider: p.kind,
                tokensIn: countTokens(messages.map((m) => m.content).join(' ')),
                tokensOut: countTokens(text),
                cached: false,
                latencyMs: Date.now() - started,
              }
            }
            const json = (await res.json()) as {
              choices?: { message?: { content?: string } }[]
              usage?: { prompt_tokens: number; completion_tokens: number }
            }
            const text = json.choices?.[0]?.message?.content ?? ''
            const cached = json.usage
              ? (json.usage as unknown as { prompt_tokens_details?: { cached_tokens?: number } })
                  .prompt_tokens_details?.cached_tokens
                ? true
                : false
              : false
            return {
              text,
              model,
              provider: p.kind,
              tokensIn: json.usage?.prompt_tokens ?? countTokens(messages.map((m) => m.content).join(' ')),
              tokensOut: json.usage?.completion_tokens ?? countTokens(text),
              cached,
              latencyMs: Date.now() - started,
            }
          }
          lastError = await responseError(res)

          // Mark model health on quota exhaustion or error
          if (res.status === 429 || lastError.toLowerCase().includes('quota') || lastError.toLowerCase().includes('rate_limit') || lastError.toLowerCase().includes('resource_exhausted')) {
            markModelExhausted(model, `Quota completed (HTTP ${res.status}): ${lastError}`)
          } else if (res.status === 404 || lastError.toLowerCase().includes('no longer available') || lastError.toLowerCase().includes('deprecated')) {
            markModelExhausted(model, `Model retired: ${lastError}`, 24 * 60 * 60 * 1000)
          }

          // Ollama's OpenAI-compatible endpoint rejects
          // `response_format.json_schema` with a 400, and — verified against
          // Ollama 0.35.1 — silently IGNORES a top-level `format` field on
          // that same endpoint (HTTP 200 with prose, no schema applied). The
          // only dialect that actually grammar-constrains output is the native
          // `/api/chat` endpoint. Fall back to it before giving up.
          if (res.status === 400 && opts.jsonSchema && !usedOllamaFormat) {
            usedOllamaFormat = true
            try {
              return await ollamaNativeChat(base, messages, opts, model, p.kind, started)
            } catch (nativeErr) {
              lastError = nativeErr instanceof Error ? nativeErr.message : String(nativeErr)
            }
          }
          if (res.status === 400 && !lastError.includes('not supported') && !lastError.includes('is no longer available')) {
            break
          }
          console.warn(`[AI Failover] Model ${model} returned ${res.status} (${lastError}). Seamlessly trying next candidate...`)
        } catch (fetchErr) {
          lastError = fetchErr instanceof Error ? fetchErr.message : String(fetchErr)
          console.warn(`[AI Failover] Request to model ${model} failed (${lastError}). Seamlessly trying next candidate...`)
        }
      }
      throw new Error(lastError || 'Default AI request failed')
    },
  }
}

async function responseError(res: Response): Promise<string> {
  const body = await res.text().catch(() => '')
  try {
    const j = JSON.parse(body)
    return j.error?.message ?? `${res.status} ${res.statusText}`
  } catch {
    return body.slice(0, 300) || `${res.status} ${res.statusText}`
  }
}

function openAIModelFor(kind: AIProviderKind): string {
  switch (kind) {
    case 'anthropic':
      return 'claude-sonnet-4-5'
    case 'google':
      return GOOGLE_MODEL
    case 'openrouter':
      return 'openai/gpt-4o-mini'
    case 'groq':
      return 'llama-3.3-70b-versatile'
    default:
      return 'gpt-4o-mini'
  }
}

// Accepts "gemini-3.5-flash", "models/gemini-3.5-flash" or a bare id and
// returns the id the generateContent URL expects.
interface ModelHealth {
  exhaustedUntil: number
  reason: string
}
const modelHealthMap = new Map<string, ModelHealth>()

export function markModelExhausted(model: string, reason = 'Quota completed', durationMs = 30 * 60 * 1000): void {
  const normalized = normalizeGoogleModel(model) || model.trim()
  modelHealthMap.set(normalized, {
    exhaustedUntil: Date.now() + durationMs,
    reason,
  })
  console.warn(`[AI Failover] Marked model "${normalized}" as temporarily unavailable (${reason}). Active failover enabled for ${Math.round(durationMs / 60000)} minutes.`)
}

export function isModelHealthy(model: string): boolean {
  const normalized = normalizeGoogleModel(model) || model.trim()
  const health = modelHealthMap.get(normalized)
  if (!health) return true
  if (Date.now() > health.exhaustedUntil) {
    modelHealthMap.delete(normalized)
    return true
  }
  return false
}

let lastPollinationsCallAt = 0

async function pollinationsChat(
  messages: ChatMessage[],
  opts: ChatOptions,
  started: number,
): Promise<ChatResult> {
  const subModel = (opts.model || 'pollinations:openai').replace(/^pollinations:/, '') || 'openai'
  // Pollinations anonymous endpoint enforces a ~4.5s spacing between requests per IP.
  const elapsed = Date.now() - lastPollinationsCallAt
  if (lastPollinationsCallAt > 0 && elapsed < 4600) {
    await new Promise((r) => setTimeout(r, 4600 - elapsed))
  }
  lastPollinationsCallAt = Date.now()

  const body: Record<string, unknown> = {
    model: subModel,
    messages,
    temperature: opts.temperature ?? 0.7,
    seed: Math.floor(Math.random() * 100000),
  }
  if (opts.jsonMode) {
    body.jsonMode = true
  }

  const attempt = async () => {
    const res = await networkFetch(
      'https://text.pollinations.ai/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
      opts.timeoutMs ?? 25000,
    )
    if (!res.ok) {
      throw new Error(`Pollinations HTTP ${res.status}`)
    }
    return await res.text()
  }

  let text: string
  try {
    text = await attempt()
  } catch {
    // Wait once for cooldown and retry
    await new Promise((r) => setTimeout(r, 4800))
    lastPollinationsCallAt = Date.now()
    text = await attempt()
  }

  if (opts.onDelta && text) {
    opts.onDelta(text)
  }

  return {
    text,
    model: `pollinations:${subModel}`,
    provider: 'openai',
    tokensIn: countTokens(messages.map((m) => m.content).join(' ')),
    tokensOut: countTokens(text),
    cached: false,
    latencyMs: Date.now() - started,
  }
}

function normalizeGoogleModel(model: string): string {
  const stripped = model.trim().replace(/^models\//, '')
  if (
    stripped === 'auto' ||
    stripped === 'gemini-2.5-flash' ||
    stripped === 'gemini-1.5-flash' ||
    stripped === 'gemini-1.5-pro' ||
    stripped === 'gemini-2.0-flash' ||
    stripped === 'gemini-2.0-flash-lite'
  ) {
    return GOOGLE_MODEL
  }
  if (!stripped.startsWith('gemini-') && !stripped.startsWith('gemma-')) {
    return 'gemini-3.5-flash-lite'
  }
  return stripped || GOOGLE_MODEL
}

// Model ids to try, in order, prioritizing verified healthy models over quota-exhausted models.
function googleModelChain(model: string): string[] {
  const primary = normalizeGoogleModel(model) || GOOGLE_MODEL
  const allCandidates = [primary, ...GOOGLE_FALLBACK_MODELS.filter((m) => m !== primary)]
  const unique = Array.from(new Set(allCandidates))
  const healthy = unique.filter((m) => isModelHealthy(m))
  const exhausted = unique.filter((m) => !isModelHealthy(m))
  return healthy.length > 0 ? [...healthy, ...exhausted] : unique
}

// Google returns 404 once a model is retired, 429 when the per-model free-tier
// quota is spent, and 500/502/503/504 under load. All are worth an immediate retry on a
// different model in the fallback chain.
function isRetryableGoogleStatus(status: number, message?: string): boolean {
  if (status === 400 || status === 404 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504) return true
  if (message) {
    const lower = message.toLowerCase()
    if (
      lower.includes('quota') ||
      lower.includes('resource_exhausted') ||
      lower.includes('rate limit') ||
      lower.includes('rate-limit') ||
      lower.includes('too many requests') ||
      lower.includes('no longer available') ||
      lower.includes('not supported') ||
      lower.includes('deprecated') ||
      lower.includes('overloaded') ||
      lower.includes('timed out') ||
      lower.includes('timeout')
    ) {
      return true
    }
  }
  return false
}

export interface SelectableAIModel {
  id: string
  label: string
  shortLabel: string
  family: 'auto' | 'free-non-gemini' | 'gemini-free' | 'groq-openrouter'
  badge: string
  description: string
}

export const SELECTABLE_AI_MODELS: SelectableAIModel[] = [
  {
    id: 'auto',
    label: 'Auto (Smart Router)',
    shortLabel: 'Auto',
    family: 'auto',
    badge: 'Recommended',
    description: 'Automatically picks the fastest healthy model with instant quota failover',
  },
  {
    id: 'pollinations:openai',
    label: 'GPT-OSS 20B (OpenAI Free)',
    shortLabel: 'GPT-OSS 20B',
    family: 'free-non-gemini',
    badge: 'Free · Non-Gemini',
    description: 'OpenAI-compatible 20B reasoning model with free usage outside Gemini quotas',
  },
  {
    id: 'pollinations:openai-fast',
    label: 'GPT-OSS Fast (OpenAI Free)',
    shortLabel: 'GPT-OSS Fast',
    family: 'free-non-gemini',
    badge: 'Free · Fast',
    description: 'Low-latency OpenAI-compatible free model for quick explanations',
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: 'Gemini 3.5 Lite',
    family: 'gemini-free',
    badge: 'Free · High Quota',
    description: 'Ultra-fast 3.5 Lite model with its own dedicated 1,500 req/day free pool',
  },
  {
    id: 'gemini-3.1-flash-lite',
    label: 'Gemini 3.1 Flash-Lite',
    shortLabel: 'Gemini 3.1 Lite',
    family: 'gemini-free',
    badge: 'Free · High Quota',
    description: 'Lightweight 3.1 Flash model with separate daily free quota',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash-Lite',
    shortLabel: 'Gemini 2.5 Lite',
    family: 'gemini-free',
    badge: 'Free · Instant',
    description: 'Sub-second responses with 1,500 req/day free usage',
  },
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: 'Gemini 3.8 Flash',
    family: 'gemini-free',
    badge: 'Free · Smartest',
    description: 'Flagship Flash 3.8 model for deep derivations, math, and technical synthesis',
  },
  {
    id: 'gemini-3.7-flash',
    label: 'Gemini 3.7 Flash',
    shortLabel: 'Gemini 3.7 Flash',
    family: 'gemini-free',
    badge: 'Free · Reasoning',
    description: 'Balanced reasoning model with separate free quota bucket',
  },
  {
    id: 'gemini-3-flash-preview',
    label: 'Gemini 3.0 Flash',
    shortLabel: 'Gemini 3.0 Flash',
    family: 'gemini-free',
    badge: 'Free · Fast',
    description: 'High-speed multi-disciplinary Flash model',
  },
  {
    id: 'gemini-flash-lite-latest',
    label: 'Gemini Flash-Lite Latest',
    shortLabel: 'Flash-Lite Latest',
    family: 'gemini-free',
    badge: 'Free · Extra Pool',
    description: 'Rolling latest Flash-Lite endpoint for extra daily free capacity',
  },
  {
    id: 'llama-3.3-70b-versatile',
    label: 'Llama 3.3 70B (Groq / OpenRouter)',
    shortLabel: 'Llama 3.3 70B',
    family: 'groq-openrouter',
    badge: '14.4k/day Free Key',
    description: 'Meta Llama 3.3 70B (uses Groq/OpenRouter key if configured, or auto-routes)',
  },
  {
    id: 'deepseek/deepseek-chat-v3-0324:free',
    label: 'DeepSeek V3 (OpenRouter Free)',
    shortLabel: 'DeepSeek V3',
    family: 'groq-openrouter',
    badge: 'OpenRouter Free',
    description: 'DeepSeek V3 685B MoE (uses OpenRouter key if configured, or auto-routes)',
  },
]

// ── Model registry ──────────────────────────────────────────────
// These are routing defaults, kept in the registry so they can be
// changed without code changes.

export const MODEL_REGISTRY: ModelCapability[] = [
  {
    id: 'pollinations-openai',
    model: 'pollinations:openai',
    provider: 'google',
    context_window: 128000,
    max_output: 8192,
    cost_per_mtok_in: 0,
    cost_per_mtok_out: 0,
    quality: 4,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'pollinations-openai-fast',
    model: 'pollinations:openai-fast',
    provider: 'google',
    context_window: 128000,
    max_output: 8192,
    cost_per_mtok_in: 0,
    cost_per_mtok_out: 0,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'openai-gpt-4o-mini',
    model: 'gpt-4o-mini',
    provider: 'openai',
    context_window: 128000,
    max_output: 16384,
    cost_per_mtok_in: 0.15,
    cost_per_mtok_out: 0.6,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'openai-gpt-4o',
    model: 'gpt-4o',
    provider: 'openai',
    context_window: 128000,
    max_output: 16384,
    cost_per_mtok_in: 2.5,
    cost_per_mtok_out: 10,
    quality: 5,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'anthropic-sonnet',
    model: 'claude-sonnet-4-5',
    provider: 'anthropic',
    context_window: 200000,
    max_output: 64000,
    cost_per_mtok_in: 3.0,
    cost_per_mtok_out: 15.0,
    quality: 5,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'anthropic-haiku',
    model: 'claude-haiku-4-5',
    provider: 'anthropic',
    context_window: 200000,
    max_output: 8000,
    cost_per_mtok_in: 1.0,
    cost_per_mtok_out: 5.0,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash',
    model: GOOGLE_MODEL,
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.3,
    cost_per_mtok_out: 2.5,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'google-flash-lite',
    model: 'gemini-2.5-flash-lite',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.4,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash-lite-3-1-std',
    model: 'gemini-3.1-flash-lite',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.4,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash-lite-3-5',
    model: 'gemini-3.5-flash-lite',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.4,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash-3-7',
    model: 'gemini-3.7-flash',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.25,
    cost_per_mtok_out: 1.0,
    quality: 5,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'google-flash-3-0-preview',
    model: 'gemini-3-flash-preview',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.2,
    cost_per_mtok_out: 0.8,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'google-flash-lite-latest',
    model: 'gemini-flash-lite-latest',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.4,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash-lite-3-1',
    model: 'gemini-3.1-flash-lite-preview',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.4,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'google-flash-3-8',
    model: 'gemini-3.8-flash',
    provider: 'google',
    context_window: 1000000,
    max_output: 65536,
    cost_per_mtok_in: 0.3,
    cost_per_mtok_out: 1.2,
    quality: 5,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'openrouter-gpt4omini',
    model: 'openai/gpt-4o-mini',
    provider: 'openrouter',
    context_window: 128000,
    max_output: 16384,
    cost_per_mtok_in: 0.1,
    cost_per_mtok_out: 0.5,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
  {
    id: 'openrouter-deepseek-free',
    model: 'deepseek/deepseek-chat-v3-0324:free',
    provider: 'openrouter',
    context_window: 128000,
    max_output: 16384,
    cost_per_mtok_in: 0,
    cost_per_mtok_out: 0,
    quality: 5,
    speed: 4,
    capabilities: ['chat', 'reasoning', 'structured'],
  },
  {
    id: 'groq-llama',
    model: 'llama-3.3-70b-versatile',
    provider: 'groq',
    context_window: 128000,
    max_output: 32768,
    cost_per_mtok_in: 0.59,
    cost_per_mtok_out: 0.79,
    quality: 4,
    speed: 5,
    capabilities: ['chat', 'structured'],
  },
]
