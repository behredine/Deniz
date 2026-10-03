// Settings page (spec §33): AI, learning, reader, audio, privacy, appearance.

import { useEffect, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useAI } from '../stores/useAI'
import { useAudio } from '../stores/useAudio'
import { queryAll } from '../lib/db'
import type { AIProviderKind, AppSettings } from '../types'
import { Button } from '../components/ui/button'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Field, Input, Select } from '../components/ui/input'
import { PageHeader } from '../components/layout/AppShell'
import { KeyRound, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import { defaultAIStatus, registerOmniRouteKey, isDefaultAIProvider } from '../lib/ai/omniroute'
import { isLocalBaseUrl } from '../lib/ai/providers'

const PROVIDER_KINDS: { value: AIProviderKind; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'google', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'groq', label: 'Groq' },
  { value: 'custom', label: 'Custom (OpenAI-compatible)' },
  { value: 'local', label: 'Local model (Ollama / llama.cpp)' },
]

export function SettingsPage() {
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const { providers, activeProvider, saveProvider, deleteProvider, activateProvider, loadProviders } = useAI()
  const audio = useAudio()
  const [apiKey, setApiKey] = useState('')
  const [providerName, setProviderName] = useState('')
  const [providerKind, setProviderKind] = useState<AIProviderKind>('openai')
  const [baseUrl, setBaseUrl] = useState('')
  const [providerModel, setProviderModel] = useState('')
  const [usage, setUsage] = useState<{ tokens: number; cost: number; calls: number; cached: number } | null>(null)
  const [defaultStatus, setDefaultStatus] = useState<'online' | 'offline'>('offline')

  useEffect(() => {
    void loadProviders()
    void defaultAIStatus().then(setDefaultStatus)
    const timer = setInterval(() => {
      void defaultAIStatus().then(setDefaultStatus)
    }, 4000)
    void (async () => {
      const rows = await queryAll<{ tokens: number; cost: number; calls: number; cached: number }>(
        `SELECT COALESCE(SUM(tokens_in + tokens_out),0) AS tokens,
                COALESCE(SUM(cost_usd),0) AS cost,
                COUNT(*) AS calls,
                COALESCE(SUM(cached),0) AS cached
         FROM ai_usage`,
      )
      if (rows[0]) setUsage(rows[0])
    })()
    return () => clearInterval(timer)
  }, [loadProviders])

  // A local server (Ollama / llama.cpp / LM Studio) needs no API key and
  // always needs a model id. Selecting the "local" kind implies it even
  // before a URL has been typed.
  const localEndpoint = providerKind === 'local' || isLocalBaseUrl(baseUrl.trim())

  const addProvider = async () => {
    if (!apiKey.trim() && !localEndpoint) return
    if (localEndpoint && !providerModel.trim()) return
    await saveProvider({
      name: providerName.trim() || PROVIDER_KINDS.find((k) => k.value === providerKind)?.label || 'AI Provider',
      kind: providerKind,
      api_key: apiKey.trim(),
      base_url: baseUrl.trim() || undefined,
      model: providerModel.trim() || undefined,
      enabled: true,
    })
    if (providerKind !== 'custom') void registerOmniRouteKey(providerKind, apiKey.trim())
    setApiKey('')
    setBaseUrl('')
    setProviderModel('')
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader title="Settings" subtitle="Configure Deniz to fit how you learn" />
      <div className="mx-auto max-w-3xl space-y-5 px-6 pb-12">
        {/* AI */}
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <KeyRound size={13} className="text-sky-500" /> AI Providers
              </CardTitle>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deniz includes a built-in Default AI provider so you can study your documents immediately without configuration. You can also connect your own API keys below anytime.
              </p>
            </div>
          </CardHeader>
          <CardBody className="space-y-4">
            {providers.map((p) => {
              const isDefault = isDefaultAIProvider(p)
              return (
                <div key={p.id} className="flex items-center gap-3 rounded-lg border border-slate-100 p-3 dark:border-slate-700">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/10 font-mono text-[10px] font-bold uppercase text-sky-600 dark:text-sky-400">
                    {isDefault ? 'DEF' : p.kind.slice(0, 3)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[13px] font-medium">{isDefault ? 'Deniz Default AI' : p.name}</span>
                      {isDefault && (
                        <span className="rounded bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                          Built-in
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isDefault
                        ? `Ready to study · ${defaultStatus === 'online' ? 'Active' : 'Initializing…'}`
                        : `${p.kind} · ${p.model ? `model ${p.model}` : p.api_key ? `key ••••${p.api_key.slice(-4)}` : 'no key'}`}
                      {activeProvider?.id === p.id && <span className="ml-2 font-medium text-emerald-500">active</span>}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => activateProvider(p.id)}>
                    Set active
                  </Button>
                  {!isDefault && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-slate-300 hover:text-rose-500"
                      onClick={async () => {
                        await deleteProvider(p.id)
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  )}
                </div>
              )
            })}

            <div className="space-y-3 rounded-lg border border-dashed border-slate-200 p-3 dark:border-slate-700">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Provider">
                  <Select
                    value={providerKind}
                    onChange={(v) => {
                      const kind = v as AIProviderKind
                      setProviderKind(kind)
                      // Prefill the loopback address so picking "Local" needs
                      // nothing but a model id.
                      if (kind === 'local' && !baseUrl.trim()) setBaseUrl('http://127.0.0.1:11434/v1')
                    }}
                    options={PROVIDER_KINDS}
                  />
                </Field>
                <Field label="Display name">
                  <Input value={providerName} onChange={(e) => setProviderName(e.target.value)} placeholder="My provider" />
                </Field>
              </div>
              <Field
                label="API key"
                hint={
                  localEndpoint
                    ? 'Optional for local servers — leave empty. Ollama and llama.cpp do not authenticate.'
                    : 'Stored locally on this device — never exposed to the frontend bundle or sent anywhere except the provider.'
                }
              >
                <Input
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  type="password"
                  placeholder={localEndpoint ? 'not required' : 'sk-…'}
                  autoComplete="off"
                />
              </Field>
              <Field
                label="Base URL (optional, for custom providers)"
                hint="Local model servers use http://127.0.0.1:11434/v1 (Ollama)."
              >
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                />
              </Field>
              {localEndpoint && (
                <Field
                  label="Model"
                  hint="Required for local servers. Run `ollama list` to see installed models."
                >
                  <Input
                    value={providerModel}
                    onChange={(e) => setProviderModel(e.target.value)}
                    placeholder="qwen2.5:3b"
                    autoComplete="off"
                  />
                </Field>
              )}
              <div className="flex items-center justify-between">
                <Select
                  value={settings.ai_default_strategy}
                  onChange={(v) => setSettings({ ai_default_strategy: v })}
                  options={[
                    { value: 'fast', label: 'Strategy: speed first (cheapest models)' },
                    { value: 'balanced', label: 'Strategy: balanced quality/cost' },
                    { value: 'quality', label: 'Strategy: highest quality' },
                  ]}
                  className="max-w-xs"
                />
                <Button
                  onClick={addProvider}
                  disabled={
                    !(
                      apiKey.trim() ||
                      (localEndpoint && providerModel.trim())
                    )
                  }
                >
                  <Plus size={13} /> Add provider
                </Button>
              </div>
            </div>

            {usage && (
              <div className="flex items-center gap-4 rounded-lg bg-slate-50 p-3 text-[12px] dark:bg-slate-800/50">
                <div>
                  <div className="font-semibold">{(usage.tokens / 1000).toFixed(1)}k</div>
                  <div className="text-[10px] text-slate-400">tokens used</div>
                </div>
                <div>
                  <div className="font-semibold">${usage.cost.toFixed(3)}</div>
                  <div className="text-[10px] text-slate-400">est. cost</div>
                </div>
                <div>
                  <div className="font-semibold">{usage.calls}</div>
                  <div className="text-[10px] text-slate-400">AI calls</div>
                </div>
                <div>
                  <div className="font-semibold">{Math.round((usage.cached / Math.max(1, usage.calls)) * 100)}%</div>
                  <div className="text-[10px] text-slate-400">cache hits</div>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        {/* Learning */}
        <Card>
          <CardHeader>
            <CardTitle>Learning</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <Field label="Comprehension check" hint="A lightweight 3-question check when you linger on a page.">
              <Select
                value={settings.comprehension_check}
                onChange={(v) => setSettings({ comprehension_check: v as AppSettings['comprehension_check'] })}
                options={[
                  { value: 'off', label: 'Off' },
                  { value: '3min', label: 'After 3 minutes' },
                  { value: '5min', label: 'After 5 minutes' },
                  { value: '10min', label: 'After 10 minutes' },
                  { value: 'custom', label: 'Custom interval' },
                ]}
              />
            </Field>
            {settings.comprehension_check === 'custom' && (
              <Field label="Custom interval (minutes)">
                <Input
                  type="number"
                  value={settings.comprehension_custom_minutes}
                  onChange={(e) => setSettings({ comprehension_custom_minutes: Math.max(1, parseInt(e.target.value) || 5) })}
                />
              </Field>
            )}
            <Field label="Quiz frequency">
              <Select
                value={settings.quiz_frequency}
                onChange={(v) => setSettings({ quiz_frequency: v as AppSettings['quiz_frequency'] })}
                options={[
                  { value: 'never', label: 'Never suggest' },
                  { value: 'chapter', label: 'After each chapter' },
                  { value: 'section', label: 'After each section' },
                ]}
              />
            </Field>
            <Field label="Quiz difficulty">
              <Select
                value={settings.quiz_difficulty}
                onChange={(v) => setSettings({ quiz_difficulty: v as AppSettings['quiz_difficulty'] })}
                options={[
                  { value: 'easy', label: 'Easy' },
                  { value: 'auto', label: 'Adaptive (based on your accuracy)' },
                  { value: 'hard', label: 'Challenging' },
                ]}
              />
            </Field>
          </CardBody>
        </Card>

        {/* Reader */}
        <Card>
          <CardHeader>
            <CardTitle>Reader</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Font size">
                <Input
                  type="number"
                  value={settings.reader_font_size}
                  onChange={(e) => setSettings({ reader_font_size: Math.max(12, Math.min(28, parseInt(e.target.value) || 17)) })}
                />
              </Field>
              <Field label="Reading width">
                <Input
                  type="number"
                  value={settings.reader_width}
                  onChange={(e) => setSettings({ reader_width: Math.max(30, Math.min(80, parseInt(e.target.value) || 60)) })}
                />
              </Field>
            </div>
            <Field label="Theme">
              <Select
                value={settings.theme}
                onChange={(v) => setSettings({ theme: v as AppSettings['theme'] })}
                options={[
                  { value: 'light', label: 'Light' },
                  { value: 'dark', label: 'Dark' },
                  { value: 'system', label: 'Follow system' },
                ]}
              />
            </Field>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={settings.reduced_motion}
                onChange={(e) => setSettings({ reduced_motion: e.target.checked })}
                className="accent-sky-500"
              />
              Reduce motion
            </label>
          </CardBody>
        </Card>

        {/* Audio */}
        <Card>
          <CardHeader>
            <CardTitle>Audio</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <Field label="Default volume">
              <Input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.audio_volume}
                onChange={(e) => {
                  const v = parseFloat(e.target.value)
                  setSettings({ audio_volume: v })
                  audio.setVolume(v)
                }}
              />
            </Field>
            <label className="flex items-center gap-2 text-[13px]">
              <input
                type="checkbox"
                checked={settings.audio_shuffle}
                onChange={(e) => setSettings({ audio_shuffle: e.target.checked })}
                className="accent-sky-500"
              />
              Shuffle by default
            </label>
          </CardBody>
        </Card>

        {/* Privacy */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck size={13} className="text-emerald-400" /> Privacy
            </CardTitle>
          </CardHeader>
          <CardBody className="space-y-3 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">
            <p>
              Your documents and study history live <strong>on this computer</strong>. Deniz never uploads
              your library.
            </p>
            <p>
              When you use Deniz Chat, only a small relevant excerpt (the current page and a few matching
              paragraphs) is sent to your configured AI provider — never the whole document, and never other
              documents.
            </p>
            <div className="flex items-center justify-between rounded-lg border border-rose-200/60 p-3">
              <div>
                <div className="text-[13px] font-medium text-rose-600 dark:text-rose-400">Delete all data</div>
                <div className="text-[11px]">Removes local library, history and settings from this device.</div>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  if (!confirm('Delete ALL local data? This cannot be undone.')) return
                  localStorage.clear()
                  const db = (await import('../lib/db')).getDB
                  const d = await db()
                  const { persist } = await import('../lib/db')
                  for (const t of [
                    'documents', 'document_sections', 'document_pages', 'document_chunks', 'concepts',
                    'concept_relations', 'questions', 'conversations', 'messages', 'quizzes',
                    'quiz_questions', 'quiz_attempts', 'learning_evidence', 'learner_concept_state',
                    'study_sessions', 'page_visits', 'audio_tracks', 'playlists', 'playlist_tracks',
                    'settings', 'ai_providers', 'ai_usage',
                  ]) {
                    try {
                      d.run(`DROP TABLE IF EXISTS ${t}`)
                    } catch {
                      /* noop */
                    }
                  }
                  await persist(d)
                  window.location.reload()
                }}
              >
                Delete all data
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
