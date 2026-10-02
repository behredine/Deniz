// OmniRoute is an optional local OpenAI-compatible sidecar. Keeping this
// adapter small means the rest of the app can use the normal provider shape.

import type { AIProvider, AIProviderKind } from '../../types'
import { tauriInvoke } from '../platform'

export const OMNIROUTE_URL = 'http://127.0.0.1:20128/v1'
export const OMNIROUTE_HEALTH_URL = 'http://127.0.0.1:20128/api/monitoring/health'
export const DEFAULT_AI_PROVIDER_ID = 'deniz-default'
export const OMNIROUTE_PROVIDER_ID = DEFAULT_AI_PROVIDER_ID

export const defaultAIProvider: AIProvider = {
  id: DEFAULT_AI_PROVIDER_ID,
  name: 'Deniz Default AI',
  kind: 'custom',
  api_key: '',
  base_url: OMNIROUTE_URL,
  enabled: true,
}

// Backward-compatible alias
export const keylessProvider = defaultAIProvider

export function isDefaultAIProvider(provider?: Pick<AIProvider, 'base_url' | 'id'> | null): boolean {
  if (!provider) return false
  return (
    provider.id === DEFAULT_AI_PROVIDER_ID ||
    provider.id === 'omniroute-local' ||
    provider.base_url?.replace(/\/$/, '') === OMNIROUTE_URL
  )
}

// Backward-compatible alias
export const isOmniRouteProvider = isDefaultAIProvider

async function omniFetch(url: string, init?: RequestInit): Promise<Response> {
  // Tauri's HTTP plugin bypasses WebView CORS/CSP restrictions. Browser fetch
  // remains the fallback for the web build.
  try {
    const mod = await import('@tauri-apps/plugin-http')
    if ('fetch' in mod) {
      return await (mod as unknown as { fetch: typeof fetch }).fetch(url, {
        ...init,
        timeout: 4000,
      } as Record<string, unknown> as RequestInit) as unknown as Response
    }
  } catch {
    // Browser/dev-server fallback below.
  }
  return fetch(url, init)
}

export async function defaultAIStatus(timeoutMs = 2500): Promise<'online' | 'offline'> {
  try {
    const isListening = await tauriInvoke<boolean>('check_omniroute_status')
    if (isListening) return 'online'
  } catch {
    // Fall through to HTTP probe if not running under Tauri
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await omniFetch(OMNIROUTE_HEALTH_URL, {
      signal: controller.signal,
    })
    if (response.ok || response.status === 200 || response.status === 401 || response.status === 403) {
      return 'online'
    }
    return 'offline'
  } catch {
    // Secondary fallback: probe /v1/models
    try {
      const resp2 = await omniFetch(`${OMNIROUTE_URL}/models`, {
        signal: controller.signal,
      })
      if (resp2.ok || resp2.status === 200 || resp2.status === 401 || resp2.status === 403) {
        return 'online'
      }
    } catch {
      // Offline
    }
    return 'offline'
  } finally {
    window.clearTimeout(timer)
  }
}

// Backward-compatible alias
export const omniRouteStatus = defaultAIStatus

// Register provider key into OmniRoute's connection pool
export async function registerOmniRouteKey(kind: Exclude<AIProviderKind, 'custom'>, apiKey: string): Promise<boolean> {
  const trimmedKey = apiKey.trim()
  if (!trimmedKey) return false

  try {
    const ok = await tauriInvoke<boolean>('register_omniroute_key', {
      provider: kind,
      apiKey: trimmedKey,
    })
    if (ok) return true
  } catch {
    // Fall back to HTTP if not running under Tauri
  }

  try {
    const omniProvider = kind === 'google' ? 'gemini' : kind
    const response = await omniFetch('http://127.0.0.1:20128/api/providers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: omniProvider,
        name: omniProvider,
        apiKey: trimmedKey,
      }),
    })
    return response.ok
  } catch {
    return false
  }
}
