// AI provider abstraction. API calls are made from the frontend via
// fetch (or Tauri HTTP plugin). Keys are stored via the settings store.
// Model routing decides which provider/model per operation.

import type { AIProvider, AIProviderKind, ModelCapability } from '../../types'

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
}

const OPENAI_URL = 'https://api.openai.com/v1'
const ANTHROPIC_URL = 'https://api.anthropic.com/v1'
const GOOGLE_URL = 'https://generativelanguage.googleapis.com/v1beta'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1'
const GROQ_URL = 'https://api.groq.com/openai/v1'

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

async function networkFetch(url: string, init: RequestInit, timeoutMs = 60000): Promise<Response> {
  // Under Tauri use the HTTP plugin to avoid CORS restrictions.
  try {
const mod = await import('@tauri-apps/plugin-http')
    if ('fetch' in mod) {
      const res = await (mod as unknown as { fetch: typeof fetch }).fetch(url, {
        ...init,
        timeout: timeoutMs,
      } as Record<string, unknown> as RequestInit)
      return res as unknown as Response
    }
  } catch {
    // fall back to browser fetch
  }
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

export async function createProvider(p: AIProvider): Promise<ProviderClient> {
  const base = baseUrl(p.kind, p.base_url)
  const headers = () => ({ ...authHeader(p.kind, p.api_key), 'Content-Type': 'application/json' })

  return {
    kind: p.kind,
    defaultModel: openAIModelFor(p.kind),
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

      if (p.kind === 'google') {
        const body = {
          contents: messages
            .filter((m) => m.role !== 'system')
            .map((m) => ({
              role: m.role === 'assistant' ? 'model' : 'user',
              parts: [{ text: m.content }],
            })),
          generationConfig: {
            temperature: opts.temperature ?? 0.7,
            maxOutputTokens: opts.maxTokens ?? 4096,
          },
        }
        if (opts.jsonMode) {
          ;(body.generationConfig as Record<string, unknown>).responseMimeType = 'application/json'
        }
        const res = await networkFetch(`${base}/models/${opts.model}:generateContent`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new Error(await responseError(res))
        const json = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[]
          usageMetadata?: { promptTokenCount: number; candidatesTokenCount: number }
        }
        const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? ''
        return {
          text,
          model: opts.model,
          provider: p.kind,
          tokensIn: json.usageMetadata?.promptTokenCount ?? countTokens(messages.map((m) => m.content).join(' ')),
          tokensOut: json.usageMetadata?.candidatesTokenCount ?? countTokens(text),
          cached: false,
          latencyMs: Date.now() - started,
        }
      }

      // OpenAI-compatible (openai, openrouter, groq, custom).
      const body: Record<string, unknown> = {
        model: opts.model,
        messages,
        temperature: opts.temperature ?? 0.7,
        max_tokens: opts.maxTokens ?? 4096,
      }
      if (opts.jsonMode) body.response_format = { type: 'json_object' }
      const res = await networkFetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: headers(),
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(await responseError(res))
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
        model: opts.model,
        provider: p.kind,
        tokensIn: json.usage?.prompt_tokens ?? countTokens(messages.map((m) => m.content).join(' ')),
        tokensOut: json.usage?.completion_tokens ?? countTokens(text),
        cached,
        latencyMs: Date.now() - started,
      }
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
      return 'gemini-2.5-flash'
    case 'openrouter':
      return 'openai/gpt-4o-mini'
    case 'groq':
      return 'llama-3.3-70b-versatile'
    default:
      return 'gpt-4o-mini'
  }
}

// ── Model registry ──────────────────────────────────────────────
// These are routing defaults, kept in the registry so they can be
// changed without code changes.

export const MODEL_REGISTRY: ModelCapability[] = [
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
    model: 'gemini-2.5-flash',
    provider: 'google',
    context_window: 1000000,
    max_output: 8192,
    cost_per_mtok_in: 0.3,
    cost_per_mtok_out: 2.5,
    quality: 4,
    speed: 5,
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
