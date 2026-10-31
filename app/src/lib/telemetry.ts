// Deniz Privacy-First Anonymous Telemetry Client (PostHog compatible)
// Tracks feature usage, install counts, and errors to guide product development.
// NEVER transmits personal documents, filenames, study text, or API keys.

import { useApp } from '../stores/useApp'

const POSTHOG_API_KEY: string =
  (import.meta.env.VITE_POSTHOG_API_KEY as string) || 'phc_p82zsxE6QufEnehptPtyuT5uiRg9EJCrQ8KTZTQVVqRa'
const POSTHOG_HOST: string = (import.meta.env.VITE_POSTHOG_HOST as string) || 'https://us.i.posthog.com'
const APP_VERSION = '0.3.4'

function getOrCreateDistinctId(): string {
  try {
    let id = localStorage.getItem('deniz_device_id')
    if (!id) {
      const randomStr = typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : 'anon_' + Math.random().toString(36).substring(2, 15)
      id = `deniz_${randomStr}`
      localStorage.setItem('deniz_device_id', id)
    }
    return id
  } catch {
    return 'deniz_anonymous_user'
  }
}

export function isTelemetryEnabled(): boolean {
  try {
    const s = useApp.getState().settings
    return s?.telemetry_enabled !== false
  } catch {
    return true
  }
}

export async function trackEvent(eventName: string, properties: Record<string, any> = {}): Promise<void> {
  if (!isTelemetryEnabled()) return

  const distinctId = getOrCreateDistinctId()
  const payload = {
    api_key: POSTHOG_API_KEY,
    event: eventName,
    distinct_id: distinctId,
    properties: {
      $lib: 'deniz-desktop',
      $app_version: APP_VERSION,
      platform: typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window ? 'desktop' : 'web',
      locale: typeof navigator !== 'undefined' ? navigator.language : 'unknown',
      screen_width: typeof window !== 'undefined' ? window.screen.width : 0,
      screen_height: typeof window !== 'undefined' ? window.screen.height : 0,
      ...properties,
    },
    timestamp: new Date().toISOString(),
  }

  // If no PostHog API key is set yet, log in dev mode and gracefully exit
  if (!POSTHOG_API_KEY) {
    if (import.meta.env.DEV) {
      console.debug('[Telemetry - Waiting for API Key]', eventName, payload.properties)
    }
    return
  }

  try {
    const endpoint = `${POSTHOG_HOST.replace(/\/$/, '')}/capture/`
    await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {
      // Offline or network unavailable: silently ignore
    })
  } catch {
    // Non-blocking telemetry
  }
}

// Lifecycle Events
export function trackAppInstalled(): void {
  void trackEvent('app_installed', {
    first_launch_time: new Date().toISOString(),
  })
}

export function trackAppOpened(): void {
  void trackEvent('app_opened', {
    launch_time: new Date().toISOString(),
  })
}

// Feature Usage Events
export function trackFeatureUsed(feature: 'reader' | 'ai_tutor' | 'notebook' | 'quiz' | 'audio' | 'library' | 'projects', details: Record<string, any> = {}): void {
  void trackEvent('feature_used', {
    feature,
    ...details,
  })
}

export function trackDocumentImported(format: string, pagesCount?: number): void {
  void trackEvent('document_imported', {
    format: (format || '').toLowerCase().replace(/^\./, ''),
    pages_count: pagesCount || 0,
  })
}

export function trackAiTutorQuery(provider: string, model: string, promptType: 'custom' | 'explain' | 'summarize' | 'quiz'): void {
  void trackEvent('ai_tutor_queried', {
    provider,
    model,
    prompt_type: promptType,
  })
}

export function trackNotebookExported(format: 'pdf' | 'markdown', chapterCount: number): void {
  void trackEvent('notebook_exported', {
    export_format: format,
    chapter_count: chapterCount,
  })
}

export function trackQuizCompleted(score: number, totalQuestions: number): void {
  void trackEvent('quiz_completed', {
    score,
    total_questions: totalQuestions,
    percentage: totalQuestions > 0 ? Math.round((score / totalQuestions) * 100) : 0,
  })
}

export function trackAudioPlayed(trackType: 'ambient' | 'focus'): void {
  void trackEvent('audio_played', {
    track_type: trackType,
  })
}

// Crash & Error Reporting
export function trackAppError(error: Error | string, context?: string): void {
  const message = typeof error === 'string' ? error : error?.message || 'Unknown error'
  const stack = typeof error === 'object' && error?.stack ? error.stack.slice(0, 300) : undefined

  void trackEvent('app_error', {
    error_message: message.slice(0, 200),
    error_stack: stack,
    error_context: context || 'global',
  })
}
