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
import { KeyRound, Plus, ShieldCheck, Trash2, DownloadCloud, RefreshCw, ArrowDownCircle, Volume2, Terminal } from 'lucide-react'
import { clsx } from 'clsx'
import { defaultAIStatus, registerOmniRouteKey, isDefaultAIProvider } from '../lib/ai/omniroute'
import { isLocalBaseUrl, SELECTABLE_AI_MODELS } from '../lib/ai/providers'
import { useUpdaterStore } from '../lib/updater'
import { speechService, SPEECH_RATES, type FormattedVoice } from '../lib/speech'

const PROVIDER_KINDS: { value: AIProviderKind; label: string }[] = [
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'google', label: 'Google Gemini' },
  { value: 'openrouter', label: 'OpenRouter' },
  { value: 'groq', label: 'Groq' },
  { value: 'custom', label: 'Custom (OpenAI-compatible)' },
  { value: 'local', label: 'Local model (Ollama / llama.cpp)' },
]

function SettingsUpdaterControls() {
  const { status, updateInfo, downloadProgress, errorMessage, lastChecked, checkForUpdate, downloadAndInstallUpdate } =
    useUpdaterStore()

  return (
    <div className="space-y-3 pt-1">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
        <div className="space-y-0.5">
          <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
            {status === 'checking' && 'Checking GitHub releases for updates...'}
            {status === 'available' && `Deniz v${updateInfo?.version} is available for download!`}
            {status === 'downloading' && `Downloading update (${downloadProgress}%)...`}
            {status === 'up-to-date' && 'Deniz is fully up to date.'}
            {status === 'error' && (errorMessage || 'Unable to reach update server.')}
            {status === 'idle' && 'Release Channel: Official Stable (GitHub Releases)'}
          </div>
          <div className="text-[11px] text-slate-400">
            {lastChecked
              ? `Last checked: ${new Date(lastChecked).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : 'Background checks run automatically on startup.'}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {status === 'available' ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => void downloadAndInstallUpdate()}
              className="gap-1.5 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              <ArrowDownCircle size={13} />
              Install Update
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void checkForUpdate({ silent: false })}
              disabled={status === 'checking' || status === 'downloading'}
              className="gap-1.5 text-xs"
            >
              <RefreshCw size={12} className={status === 'checking' ? 'animate-spin text-emerald-500' : ''} />
              {status === 'checking' ? 'Checking...' : 'Check for Updates'}
            </Button>
          )}
        </div>
      </div>

      {status === 'downloading' && (
        <div className="space-y-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
          <div className="flex justify-between text-xs font-medium text-emerald-800 dark:text-emerald-200">
            <span>Downloading and preparing installation...</span>
            <span>{downloadProgress}%</span>
          </div>
          <div className="h-2 w-full bg-emerald-200 dark:bg-emerald-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-200"
              style={{ width: `${downloadProgress}%` }}
            />
          </div>
        </div>
      )}
    </div>
  )
}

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
  const [speechRate, setSpeechRate] = useState<number>(() => speechService.getRate())
  const [selectedVoice, setSelectedVoice] = useState<string>(() => speechService.getVoiceURI())
  const [availableVoices, setAvailableVoices] = useState<FormattedVoice[]>(() => speechService.getAvailableVoices())

  useEffect(() => {
    const unsub = speechService.subscribe((st) => {
      setSpeechRate(st.rate)
      setSelectedVoice(st.selectedVoiceURI)
    })
    setAvailableVoices(speechService.getAvailableVoices())
    const onVoicesChanged = () => {
      setAvailableVoices(speechService.getAvailableVoices())
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.addEventListener('voiceschanged', onVoicesChanged)
    }
    return () => {
      unsub()
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.removeEventListener('voiceschanged', onVoicesChanged)
      }
    }
  }, [])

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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Default AI Model">
                  <Select
                    value={settings.ai_model || 'auto'}
                    onChange={(v) => setSettings({ ai_model: v })}
                    options={SELECTABLE_AI_MODELS.map((m) => ({
                      value: m.id,
                      label: `${m.label} · ${m.badge}`,
                    }))}
                  />
                </Field>
                <Field label="Routing Strategy">
                  <Select
                    value={settings.ai_default_strategy}
                    onChange={(v) => setSettings({ ai_default_strategy: v })}
                    options={[
                      { value: 'fast', label: 'Strategy: speed first (cheapest models)' },
                      { value: 'balanced', label: 'Strategy: balanced quality/cost' },
                      { value: 'quality', label: 'Strategy: highest quality' },
                    ]}
                  />
                </Field>
              </div>
              <div className="flex items-center justify-end">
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
        {/* General */}
        <Card>
          <CardHeader>
            <CardTitle>General</CardTitle>
          </CardHeader>
          <CardBody className="flex items-center justify-between">
            <div>
              <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200">Welcome Tour</div>
              <div className="text-[11px] text-slate-400">Review app features and personalize your learning workspace.</div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => useApp.getState().setRoute({ name: 'onboarding' })}
            >
              Take the tour
            </Button>
          </CardBody>
        </Card>

        {/* Engineer Mode / Software Engineering */}
        <Card className="border-emerald-500/20">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Terminal size={16} className="text-emerald-600 dark:text-emerald-400" />
              <CardTitle>Engineer Mode (Learn by Building)</CardTitle>
            </div>
          </CardHeader>
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
                  Enable Engineer Mode
                </div>
                <div className="text-[11px] text-slate-400">
                  Synthesize your reading notes, tutor questions, and quiz weak spots into scaffolded coding projects.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.engineer_mode ?? false}
                onChange={(e) => void setSettings({ engineer_mode: e.target.checked })}
                className="h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <Field label="Default Tech Stack" hint="Your primary language for capstone scaffolds">
                <Select
                  value={settings.engineer_default_stack || 'typescript'}
                  onChange={(v) => void setSettings({ engineer_default_stack: v })}
                  options={[
                    { value: 'typescript', label: 'TypeScript / Node.js' },
                    { value: 'rust', label: 'Rust / Tokio' },
                    { value: 'python', label: 'Python / FastAPI' },
                    { value: 'go', label: 'Go (Golang)' },
                    { value: 'cpp', label: 'C++20' },
                    { value: 'react', label: 'React / Fullstack' },
                  ]}
                />
              </Field>

              <Field label="Default Experience Level" hint="Calibrates boilerplate and test depth">
                <Select
                  value={settings.engineer_level || 'intermediate'}
                  onChange={(v) => void setSettings({ engineer_level: v as AppSettings['engineer_level'] })}
                  options={[
                    { value: 'beginner', label: 'Beginner / Explorer' },
                    { value: 'intermediate', label: 'Intermediate / Builder' },
                    { value: 'advanced', label: 'Senior / Hardcore' },
                  ]}
                />
              </Field>
            </div>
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

        {/* Audio & Speech */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Volume2 size={15} className="text-emerald-500" /> Audio & Speech
            </CardTitle>
          </CardHeader>
          <CardBody className="space-y-5">
            <Field label="Background audio volume">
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

            <div className="border-t border-slate-200/80 pt-4 dark:border-slate-700/80 space-y-4">
              <div>
                <div className="text-[13px] font-semibold text-slate-800 dark:text-slate-200">
                  AI Assistant Speech (Text-to-Speech)
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Natural human voice engine for listening to explanations, study notes, and answers.
                </p>
              </div>

              {/* Speed selection */}
              <div>
                <label className="block text-[12px] font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Reading Speed
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {SPEECH_RATES.map((r) => {
                    const isSelected = speechRate === r
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          speechService.setRate(r)
                          setSpeechRate(r)
                        }}
                        className={clsx(
                          'rounded-md px-3 py-1.5 text-xs font-medium transition-all cursor-pointer',
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-xs font-semibold'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700',
                        )}
                      >
                        {r}x {r === 1.25 ? '· Natural' : r === 1.0 ? '· Normal' : r === 1.5 ? '· Fast' : r === 1.75 ? '· Faster' : r >= 2.0 ? '· Turbo' : ''}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Voice selection */}
              <div className="space-y-2">
                <Field label="Voice Persona" hint="Choose from your available natural voices. Edge Natural and modern OS voices sound like real human narrators.">
                  <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
                    <div className="flex-1 min-w-[200px]">
                      <Select
                        value={selectedVoice}
                        onChange={(val) => {
                          speechService.setVoiceURI(val)
                          setSelectedVoice(val)
                        }}
                        options={[
                          { value: '', label: '✨ Auto (Google US English • Female)' },
                          ...availableVoices.map((v) => ({
                            value: v.voiceURI,
                            label: v.displayName.includes(`(${v.lang})`) ? v.displayName : `${v.displayName} (${v.lang})`,
                          })),
                        ]}
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        speechService.speak(
                          'test-sample',
                          'Hello! I am your Deniz study assistant, reading your notes and explanations with high clarity and natural speed.',
                          speechRate,
                          selectedVoice || undefined,
                        )
                      }}
                      className="shrink-0 flex items-center gap-1.5"
                      title="Play voice preview"
                    >
                      <Volume2 size={13} />
                      <span>Test Voice</span>
                    </Button>
                  </div>
                </Field>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[13px] pt-1">
              <input
                type="checkbox"
                checked={settings.audio_shuffle}
                onChange={(e) => setSettings({ audio_shuffle: e.target.checked })}
                className="accent-sky-500"
              />
              Shuffle background tracks by default
            </label>
          </CardBody>
        </Card>

        {/* Updates */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <DownloadCloud size={14} className="text-emerald-500" /> Application Updates
              </CardTitle>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-mono font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                v1.0.5
              </span>
            </div>
          </CardHeader>
          <CardBody className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Deniz automatically checks for official releases in the background. You can also trigger an immediate check below.
            </p>
            <SettingsUpdaterControls />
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

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/50 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="space-y-0.5 pr-4">
                <div className="text-[13px] font-medium text-slate-800 dark:text-slate-200">
                  Share Anonymous Usage Analytics
                </div>
                <div className="text-[11px] text-slate-400 leading-normal">
                  Helps us improve Deniz by reporting anonymous feature frequency and crash diagnostics. Never shares your documents, personal files, or API keys.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.telemetry_enabled !== false}
                onChange={(e) => setSettings({ telemetry_enabled: e.target.checked })}
                className="accent-emerald-500 h-4 w-4 shrink-0 cursor-pointer"
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-rose-200/60 p-3">
              <div>
                <div className="text-[13px] font-medium text-rose-600 dark:text-rose-400">Delete all data</div>
                <div className="text-[11px]">Removes local library, history and settings from this device.</div>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  if (!confirm('Delete all local data? This will clear your downloaded documents, study notes, and reading history permanently.')) return
                  localStorage.clear()
                  const db = (await import('../lib/db')).getDB
                  const d = await db()
                  const { persist } = await import('../lib/db')
                  for (const t of [
                    'documents', 'document_sections', 'document_pages', 'document_chunks', 'concepts',
                    'concept_relations', 'questions', 'conversations', 'messages', 'quizzes',
                    'quiz_questions', 'quiz_attempts', 'learning_evidence', 'learner_concept_state',
                    'study_sessions', 'page_visits', 'audio_tracks', 'playlists', 'playlist_tracks',
                    'settings', 'ai_providers', 'ai_usage', 'engineer_projects',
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
