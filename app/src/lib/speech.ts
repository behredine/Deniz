// Deniz Text-to-Speech Engine
// Supports native Google Voices (female Google US English as default),
// Edge Natural voices, and intelligent system voice fallback.
// Seamlessly operates in both Google Chrome / Browser mode and Desktop WebView2 mode.

export const SPEECH_RATES = [1.0, 1.25, 1.5, 1.75, 2.0, 2.25, 2.5] as const
export type SpeechRate = (typeof SPEECH_RATES)[number]

export interface FormattedVoice {
  voiceURI: string
  name: string
  displayName: string
  lang: string
  isNatural: boolean
  isRecommended: boolean
  score: number
  isGoogle?: boolean
}

export interface SpeechState {
  activeId: string | null
  isSpeaking: boolean
  isPaused: boolean
  rate: number
  selectedVoiceURI: string
}

const STORAGE_KEY_RATE = 'deniz_speech_rate'
const STORAGE_KEY_VOICE = 'deniz_speech_voice'
export const DEFAULT_VOICE_URI = 'google:en-US'

export const GOOGLE_VOICES: FormattedVoice[] = [
  { voiceURI: 'google:en-US', name: 'Google US English (en-US)', displayName: 'Google US English (en-US)', lang: 'en-US', isNatural: true, isRecommended: true, score: 500, isGoogle: true },
  { voiceURI: 'google:en-GB', name: 'Google UK English Female (en-GB)', displayName: 'Google UK English Female (en-GB)', lang: 'en-GB', isNatural: true, isRecommended: true, score: 450, isGoogle: true },
  { voiceURI: 'google:en-GB-male', name: 'Google UK English Male (en-GB)', displayName: 'Google UK English Male (en-GB)', lang: 'en-GB', isNatural: true, isRecommended: false, score: 400, isGoogle: true },
  { voiceURI: 'google:de-DE', name: 'Google Deutsch (de-DE)', displayName: 'Google Deutsch (de-DE)', lang: 'de-DE', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:es-ES', name: 'Google español (es-ES)', displayName: 'Google español (es-ES)', lang: 'es-ES', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:es-US', name: 'Google español de Estados Unidos (es-US)', displayName: 'Google español de Estados Unidos (es-US)', lang: 'es-US', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:fr-FR', name: 'Google français (fr-FR)', displayName: 'Google français (fr-FR)', lang: 'fr-FR', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:hi-IN', name: 'Google हिन्दी (hi-IN)', displayName: 'Google हिन्दी (hi-IN)', lang: 'hi-IN', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:id-ID', name: 'Google Bahasa Indonesia (id-ID)', displayName: 'Google Bahasa Indonesia (id-ID)', lang: 'id-ID', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:it-IT', name: 'Google italiano (it-IT)', displayName: 'Google italiano (it-IT)', lang: 'it-IT', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:ja-JP', name: 'Google 日本語 (ja-JP)', displayName: 'Google 日本語 (ja-JP)', lang: 'ja-JP', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:ko-KR', name: 'Google 한국어 (ko-KR)', displayName: 'Google 한국어 (ko-KR)', lang: 'ko-KR', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:nl-NL', name: 'Google Nederlands (nl-NL)', displayName: 'Google Nederlands (nl-NL)', lang: 'nl-NL', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:pl-PL', name: 'Google polski (pl-PL)', displayName: 'Google polski (pl-PL)', lang: 'pl-PL', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:pt-BR', name: 'Google português (pt-BR)', displayName: 'Google português (pt-BR)', lang: 'pt-BR', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:ru-RU', name: 'Google русский (ru-RU)', displayName: 'Google русский (ru-RU)', lang: 'ru-RU', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:tr-TR', name: 'Google Türkçe (tr-TR)', displayName: 'Google Türkçe (tr-TR)', lang: 'tr-TR', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
  { voiceURI: 'google:zh-CN', name: 'Google 中文 (zh-CN)', displayName: 'Google 中文 (zh-CN)', lang: 'zh-CN', isNatural: true, isRecommended: false, score: 300, isGoogle: true },
]

async function fetchAudioBlob(url: string): Promise<Blob | null> {
  // In Tauri desktop, use tauriFetch from @tauri-apps/plugin-http which runs via Rust and bypasses CORS
  if (typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window) {
    try {
      const { fetch: tauriFetch } = await import('@tauri-apps/plugin-http')
      const resp = await tauriFetch(url, {
        method: 'GET',
        headers: { 'User-Agent': 'Mozilla/5.0' },
      })
      if (resp.ok) {
        const buffer = await resp.arrayBuffer()
        return new Blob([buffer], { type: 'audio/mpeg' })
      }
    } catch (err) {
      console.warn('[SpeechService] tauriFetch failed, falling back:', err)
    }
  }

  // Otherwise standard fetch (e.g. if CORS proxy or direct access is available)
  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    if (resp.ok) {
      const buffer = await resp.arrayBuffer()
      return new Blob([buffer], { type: 'audio/mpeg' })
    }
  } catch (err) {
    console.warn('[SpeechService] fetch failed:', err)
  }

  return null
}

function scoreSystemVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase()
  const lang = v.lang.toLowerCase()

  // Heavy penalties for robotic monotone voices (David, Hazel)
  if (name.includes('david')) return -200
  if (name.includes('hazel')) return -200
  if (name.includes('desktop') && !name.includes('zira')) return -100

  let score = 0
  if (lang.startsWith('en')) score += 50
  if (lang.includes('en-us') || lang.includes('en_us')) score += 30

  if (name.includes('google')) score += 400
  if (name.includes('natural') || name.includes('online')) score += 300
  if (name.includes('zira')) score += 150
  if (name.includes('samantha') || name.includes('karen') || name.includes('daniel')) score += 140

  return score
}

class SpeechService {
  private activeId: string | null = null
  private rate: number = 1.25
  private selectedVoiceURI: string = DEFAULT_VOICE_URI
  private onStateChangeListeners: Set<(state: SpeechState) => void> = new Set()
  private systemVoices: SpeechSynthesisVoice[] = []
  private isSpeakingFlag: boolean = false
  private isPausedFlag: boolean = false

  // Streaming audio playback state for Google TTS
  private chunks: string[] = []
  private currentChunkIndex: number = 0
  private currentAudio: HTMLAudioElement | null = null
  private currentAudioUrl: string | null = null
  private preloadedAudio: { index: number; audio: HTMLAudioElement; url: string } | null = null
  public currentUtterance: SpeechSynthesisUtterance | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedRate = localStorage.getItem(STORAGE_KEY_RATE)
        if (savedRate) {
          const parsed = parseFloat(savedRate)
          if (!isNaN(parsed) && parsed >= 0.5 && parsed <= 3.0) {
            this.rate = parsed
          }
        }
        const savedVoice = localStorage.getItem(STORAGE_KEY_VOICE)
        if (savedVoice) {
          this.selectedVoiceURI = savedVoice
        } else {
          this.selectedVoiceURI = DEFAULT_VOICE_URI
        }
      } catch {}

      if ('speechSynthesis' in window) {
        this.loadSystemVoices()
        window.speechSynthesis.onvoiceschanged = () => {
          this.loadSystemVoices()
        }
      }
    }
  }

  private loadSystemVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    this.systemVoices = window.speechSynthesis.getVoices()
    this.notify()
  }

  public getAvailableVoices(): FormattedVoice[] {
    const googleList = [...GOOGLE_VOICES]

    // If native Web Speech voices exist (like in Chrome), check if Google voices are already listed natively
    const nativeGoogleVoices = this.systemVoices.filter((v) =>
      v.name.toLowerCase().includes('google'),
    )

    // Build the available voice list:
    // If native Google voices exist in Chrome, map them. Otherwise, provide the Google voice catalog!
    const result: FormattedVoice[] = []

    if (nativeGoogleVoices.length > 0) {
      // Browser has native Google voices (e.g. running in Chrome)
      for (const nv of nativeGoogleVoices) {
        result.push({
          voiceURI: nv.voiceURI || nv.name,
          name: nv.name,
          displayName: nv.name,
          lang: nv.lang,
          isNatural: true,
          isRecommended: nv.lang.startsWith('en'),
          score: 500,
          isGoogle: true,
        })
      }
    } else {
      // WebView2 / Desktop mode: inject full Google Voices catalog so users have all Google choices
      result.push(...googleList)
    }

    // Append non-Google system voices (Edge Natural, Zira, etc.) excluding robotic ones
    for (const sv of this.systemVoices) {
      if (sv.name.toLowerCase().includes('google')) continue
      if (sv.name.toLowerCase().includes('david') || sv.name.toLowerCase().includes('hazel')) continue

      const score = scoreSystemVoice(sv)
      if (score < 0) continue

      const isNatural = /natural|neural|online/i.test(sv.name)
      let displayName = sv.name
        .replace(/^Microsoft\s+/i, '')
        .replace(/\s+Online\s+\(Natural\)/i, ' (Natural)')
        .replace(/\s+Desktop/i, '')
        .replace(/\s+-\s+English.*$/i, '')

      if (isNatural) {
        displayName = `✨ ${displayName}`
      } else if (/zira/i.test(sv.name)) {
        displayName = `🌟 ${displayName} (Clear US)`
      }

      result.push({
        voiceURI: sv.voiceURI || sv.name,
        name: sv.name,
        displayName: `${displayName} (${sv.lang})`,
        lang: sv.lang,
        isNatural,
        isRecommended: isNatural || /zira/i.test(sv.name),
        score,
        isGoogle: false,
      })
    }

    return result
  }

  public getRate(): number {
    return this.rate
  }

  public setRate(newRate: number) {
    this.rate = Math.min(2.5, Math.max(0.5, newRate))
    try {
      localStorage.setItem(STORAGE_KEY_RATE, String(this.rate))
    } catch {}

    if (this.currentAudio) {
      this.currentAudio.playbackRate = this.rate
    }
    if (this.preloadedAudio) {
      this.preloadedAudio.audio.playbackRate = this.rate
    }
    this.notify()
  }

  public getVoiceURI(): string {
    return this.selectedVoiceURI
  }

  public setVoiceURI(uri: string) {
    this.selectedVoiceURI = uri || DEFAULT_VOICE_URI
    try {
      localStorage.setItem(STORAGE_KEY_VOICE, this.selectedVoiceURI)
    } catch {}
    this.notify()
  }

  public isSupported(): boolean {
    return true
  }

  public isSpeaking(): boolean {
    return this.isSpeakingFlag && !this.isPausedFlag
  }

  public isPaused(): boolean {
    return this.isPausedFlag
  }

  public getActiveId(): string | null {
    return this.activeId
  }

  public subscribe(listener: (state: SpeechState) => void) {
    this.onStateChangeListeners.add(listener)
    listener(this.getState())
    return () => {
      this.onStateChangeListeners.delete(listener)
    }
  }

  public getState(): SpeechState {
    return {
      activeId: this.activeId,
      isSpeaking: this.isSpeaking(),
      isPaused: this.isPaused(),
      rate: this.rate,
      selectedVoiceURI: this.selectedVoiceURI,
    }
  }

  private notify() {
    const state = this.getState()
    this.onStateChangeListeners.forEach((fn) => fn(state))
  }

  public stop(): void {
    if (this.preloadedAudio) {
      this.preloadedAudio.audio.pause()
      this.preloadedAudio.audio.src = ''
      this.preloadedAudio.audio.onended = null
      this.preloadedAudio.audio.onerror = null
      URL.revokeObjectURL(this.preloadedAudio.url)
      this.preloadedAudio = null
    }
    if (this.currentAudio) {
      this.currentAudio.pause()
      this.currentAudio.onended = null
      this.currentAudio.onerror = null
      this.currentAudio.src = ''
      this.currentAudio = null
    }
    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl)
      this.currentAudioUrl = null
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel()
    }
    this.currentUtterance = null
    this.activeId = null
    this.chunks = []
    this.currentChunkIndex = 0
    this.isSpeakingFlag = false
    this.isPausedFlag = false
    this.notify()
  }

  public pause(): void {
    if (this.isSpeakingFlag && !this.isPausedFlag) {
      if (this.currentAudio) {
        this.currentAudio.pause()
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.pause()
      }
      this.isPausedFlag = true
      this.notify()
    }
  }

  public resume(): void {
    if (this.isPausedFlag) {
      if (this.currentAudio) {
        void this.currentAudio.play()
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.resume()
      }
      this.isPausedFlag = false
      this.notify()
    }
  }

  /**
   * Speak markdown content under a given ID (e.g. message ID).
   * Toggles pause/resume if clicking the same message.
   */
  public speak(id: string, markdown: string, customRate?: number, customVoiceURI?: string): void {
    // If currently active message, toggle pause/resume
    if (this.activeId === id) {
      if (this.isPausedFlag) {
        this.resume()
        return
      } else if (this.isSpeakingFlag) {
        this.pause()
        return
      }
    }

    this.stop()

    if (customRate) {
      this.rate = customRate
    }
    if (customVoiceURI !== undefined) {
      this.selectedVoiceURI = customVoiceURI || DEFAULT_VOICE_URI
    }

    const cleanText = prepareTextForSpeech(markdown)
    if (!cleanText.trim()) return

    const chosenURI = this.selectedVoiceURI || DEFAULT_VOICE_URI
    const nativeMatch = this.findNativeSpeechSynthesisVoice(chosenURI)

    // For native SpeechSynthesis: larger natural chunks (~900 chars) preserve intonation and rhythm without artificial pauses.
    // For Google TTS streaming: packed sentence chunks (~160 chars) respect endpoint limits with 0ms preloaded transitions.
    this.chunks = nativeMatch
      ? packSentencesIntoChunks(cleanText, 900)
      : packSentencesIntoChunks(cleanText, 160)

    if (this.chunks.length === 0) return

    this.activeId = id
    this.currentChunkIndex = 0
    this.isSpeakingFlag = true
    this.isPausedFlag = false
    this.notify()

    void this.playCurrentChunk()
  }

  private async playCurrentChunk() {
    if (!this.activeId) return
    if (this.currentChunkIndex >= this.chunks.length) {
      this.stop()
      return
    }

    const chunk = this.chunks[this.currentChunkIndex]
    const chosenURI = this.selectedVoiceURI || DEFAULT_VOICE_URI

    // Check if we can use native browser SpeechSynthesis (e.g. Chrome with Google voices or Edge Natural)
    const nativeMatch = this.findNativeSpeechSynthesisVoice(chosenURI)
    if (nativeMatch) {
      this.speakChunkViaSpeechSynthesis(chunk, nativeMatch)
      return
    }

    // Otherwise, synthesize via high-clarity Google TTS audio stream
    await this.speakChunkViaGoogleTts(chunk, chosenURI)
  }

  private findNativeSpeechSynthesisVoice(uri: string): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
    if (this.systemVoices.length === 0) {
      this.systemVoices = window.speechSynthesis.getVoices()
    }

    // If URI starts with 'google:' e.g. 'google:en-US'
    if (uri.startsWith('google:')) {
      const targetLang = uri.replace('google:', '').replace('-female', '').replace('-male', '').toLowerCase()
      // Look for Chrome's native Google voice
      const found = this.systemVoices.find(
        (v) => v.name.toLowerCase().includes('google') && v.lang.toLowerCase().replace('_', '-').startsWith(targetLang),
      )
      if (found) return found
      return null // Will use Google TTS audio streaming instead
    }

    // Direct match for system voice URI or name
    const direct = this.systemVoices.find((v) => v.voiceURI === uri || v.name === uri)
    if (direct) return direct

    return null
  }

  private speakChunkViaSpeechSynthesis(chunk: string, voice: SpeechSynthesisVoice) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return

    // Do NOT call cancel() during sequential chunk playback.
    // cancel() tears down the OS audio pipeline, causing 500-1200ms dead silence between chunks.
    const utterance = new SpeechSynthesisUtterance(chunk)
    this.currentUtterance = utterance
    utterance.voice = voice
    utterance.rate = this.rate
    utterance.pitch = 1.0

    utterance.onstart = () => {
      this.isSpeakingFlag = true
      this.isPausedFlag = false
      this.notify()
    }

    utterance.onpause = () => {
      this.isPausedFlag = true
      this.notify()
    }

    utterance.onresume = () => {
      this.isPausedFlag = false
      this.notify()
    }

    utterance.onend = () => {
      if (!this.activeId) return
      this.currentChunkIndex++
      void this.playCurrentChunk()
    }

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.warn('[SpeechService] Synthesis error:', e)
      }
      if (!this.activeId) return
      this.currentChunkIndex++
      void this.playCurrentChunk()
    }

    window.speechSynthesis.speak(utterance)
  }

  private async speakChunkViaGoogleTts(chunk: string, voiceURI: string) {
    if (!this.activeId) return

    let lang = 'en-US'
    if (voiceURI.startsWith('google:')) {
      lang = voiceURI.replace('google:', '').replace('-female', '').replace('-male', '')
    } else {
      const found = GOOGLE_VOICES.find((v) => v.name === voiceURI || v.voiceURI === voiceURI)
      if (found) lang = found.lang
    }

    // If next chunk was already preloaded into memory, play instantly with zero network pause
    if (this.preloadedAudio && this.preloadedAudio.index === this.currentChunkIndex) {
      const { audio, url } = this.preloadedAudio
      this.preloadedAudio = null

      if (this.currentAudioUrl) {
        URL.revokeObjectURL(this.currentAudioUrl)
      }
      this.currentAudio = audio
      this.currentAudioUrl = url
      audio.playbackRate = this.rate

      audio.onended = () => {
        if (!this.activeId) return
        this.currentChunkIndex++
        void this.playCurrentChunk()
      }

      audio.onerror = (err) => {
        console.warn('[SpeechService] Preloaded audio play error:', err)
        if (!this.activeId) return
        this.currentChunkIndex++
        void this.playCurrentChunk()
      }

      try {
        await audio.play()
        this.isSpeakingFlag = true
        this.isPausedFlag = false
        this.notify()

        // Kick off prefetching for subsequent chunk right away
        void this.prefetchNextGoogleChunk(this.currentChunkIndex + 1, voiceURI)
        return
      } catch (err) {
        console.warn('[SpeechService] Preloaded audio playback failed, falling back:', err)
      }
    }

    // Direct fetch on demand if not preloaded
    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(chunk)}`
    const blob = await fetchAudioBlob(ttsUrl)

    if (!blob || !this.activeId) {
      // Fallback: Use best local offline voice (e.g. Zira) if network unavailable
      const fallbackVoice = this.systemVoices.find((v) => v.name.toLowerCase().includes('zira')) ||
        this.systemVoices.find((v) => !v.name.toLowerCase().includes('david') && !v.name.toLowerCase().includes('hazel'))
      if (fallbackVoice) {
        this.speakChunkViaSpeechSynthesis(chunk, fallbackVoice)
      } else {
        this.stop()
      }
      return
    }

    if (this.currentAudioUrl) {
      URL.revokeObjectURL(this.currentAudioUrl)
    }
    this.currentAudioUrl = URL.createObjectURL(blob)

    const audio = new Audio(this.currentAudioUrl)
    this.currentAudio = audio
    audio.playbackRate = this.rate

    audio.onended = () => {
      if (!this.activeId) return
      this.currentChunkIndex++
      void this.playCurrentChunk()
    }

    audio.onerror = (err) => {
      console.warn('[SpeechService] Audio play error:', err)
      if (!this.activeId) return
      this.currentChunkIndex++
      void this.playCurrentChunk()
    }

    try {
      await audio.play()
      this.isSpeakingFlag = true
      this.isPausedFlag = false
      this.notify()

      // Kick off prefetching for the next chunk
      void this.prefetchNextGoogleChunk(this.currentChunkIndex + 1, voiceURI)
    } catch (playErr) {
      console.warn('[SpeechService] Audio play interrupted:', playErr)
    }
  }

  private async prefetchNextGoogleChunk(index: number, voiceURI: string) {
    if (!this.activeId || index >= this.chunks.length) return
    const chunk = this.chunks[index]

    let lang = 'en-US'
    if (voiceURI.startsWith('google:')) {
      lang = voiceURI.replace('google:', '').replace('-female', '').replace('-male', '')
    } else {
      const found = GOOGLE_VOICES.find((v) => v.name === voiceURI || v.voiceURI === voiceURI)
      if (found) lang = found.lang
    }

    const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(lang)}&client=tw-ob&q=${encodeURIComponent(chunk)}`
    try {
      const blob = await fetchAudioBlob(ttsUrl)
      if (!blob || !this.activeId) return
      if (this.currentChunkIndex >= index) return // Discard if user advanced

      const url = URL.createObjectURL(blob)
      const audio = new Audio(url)
      audio.playbackRate = this.rate
      audio.preload = 'auto'

      if (this.preloadedAudio) {
        URL.revokeObjectURL(this.preloadedAudio.url)
      }
      this.preloadedAudio = { index, audio, url }
    } catch {
      // Background prefetch error is non-fatal
    }
  }
}

/**
 * Intelligent sentence and clause packing.
 * Packs multiple sentences together up to maxLen so TTS voices speak with natural prosody
 * and do not introduce stuttering or pauses at every full stop.
 */
function packSentencesIntoChunks(text: string, maxLen = 160): string[] {
  // Split on sentence boundaries (. ! ?) followed by whitespace
  const rawSentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  if (rawSentences.length === 0) return [text]

  const chunks: string[] = []
  let current = ''

  for (const sentence of rawSentences) {
    if (sentence.length > maxLen) {
      // Long sentence exceeding maxLen: flush current accumulator first
      if (current) {
        chunks.push(current)
        current = ''
      }
      // Split sentence by punctuation clauses (, ; :) or words
      const parts = sentence.split(/(?<=[,;:])\s+/)
      for (const part of parts) {
        if (part.length > maxLen) {
          const words = part.split(/\s+/)
          for (const word of words) {
            if (!current) {
              current = word
            } else if ((current + ' ' + word).length <= maxLen) {
              current += ' ' + word
            } else {
              chunks.push(current)
              current = word
            }
          }
        } else {
          if (!current) {
            current = part
          } else if ((current + ' ' + part).length <= maxLen) {
            current += ' ' + part
          } else {
            chunks.push(current)
            current = part
          }
        }
      }
    } else {
      // Sentence fits within maxLen: pack together with current if space permits
      if (!current) {
        current = sentence
      } else if ((current + ' ' + sentence).length <= maxLen) {
        current += ' ' + sentence
      } else {
        chunks.push(current)
        current = sentence
      }
    }
  }

  if (current) {
    chunks.push(current)
  }

  return chunks.length > 0 ? chunks : [text]
}

export function prepareTextForSpeech(markdown: string): string {
  let text = markdown

  // 1. Remove code blocks completely (do not pronounce raw code syntax or backticks)
  text = text.replace(/```[\s\S]*?```/g, ' Here is a code example. ')

  // 2. Remove display math blocks
  text = text.replace(/\$\$[\s\S]*?\$\$/g, ' mathematical formula. ')
  text = text.replace(/\\\[[\s\S]*?\\\]/g, ' mathematical formula. ')

  // 3. Remove inline math
  text = text.replace(/\\\([\s\S]*?\\\)/g, ' formula ')
  text = text.replace(/\$([^\n$]+)\$/g, ' $1 ')

  // 4. Remove Markdown images and clean links
  text = text.replace(/!\[.*?\]\(.*?\)/g, '')
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

  // 5. Remove HTML tags
  text = text.replace(/<[^>]*>/g, '')

  // 6. Remove markdown table formatting (pipes and table separators)
  text = text.replace(/^\s*\|?\s*[-:]+[-| :]*$/gm, '')
  text = text.replace(/\|/g, ', ')

  // 7. Remove markdown horizontal rules (---, ***, ___, * * *)
  text = text.replace(/^\s*([*_\-]\s*){3,}\s*$/gm, '')

  // 8. Clean headings and blockquotes
  text = text.replace(/^#{1,6}\s+/gm, '')
  text = text.replace(/^>\s*/gm, '')

  // 9. Remove study callout labels / emojis so it sounds like a human speaking
  text = text.replace(
    /\*{0,3}(?:key concept|definition|theorem|principle|worked example|example|intuition|mental model|warning|caution|takeaway|key takeaway|study note)[:\s]*\*{0,3}[:\s]*/gi,
    '',
  )
  text = text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // Emojis

  // 10. Unwrap bold, italic, strikethrough, backticks across single or multiple lines
  text = text.replace(/\*{3}([\s\S]*?)\*{3}/g, '$1')
  text = text.replace(/_{3}([\s\S]*?)_{3}/g, '$1')
  text = text.replace(/\*{2}([\s\S]*?)\*{2}/g, '$1')
  text = text.replace(/_{2}([\s\S]*?)_{2}/g, '$1')
  text = text.replace(/\*([^\n*]+)\*/g, '$1')
  text = text.replace(/_([^\n_]+)_/g, '$1')
  text = text.replace(/~~([\s\S]*?)~~/g, '$1')
  text = text.replace(/`+([^`]+)`+/g, '$1')

  // 11. Conversational expansions for natural speech
  text = text.replace(/\be\.g\.,?\s*/gi, 'for example, ')
  text = text.replace(/\bi\.e\.,?\s*/gi, 'that is, ')
  text = text.replace(/\betc\.\s*/gi, 'etcetera. ')
  text = text.replace(/\bvs\.?\s*/gi, 'versus ')
  text = text.replace(/\bw\/\s*/gi, 'with ')
  text = text.replace(/\bw\/o\s*/gi, 'without ')
  text = text.replace(/\s*&\s*/g, ' and ')
  text = text.replace(/(\d+)%/g, '$1 percent')

  // 12. Strip list bullet markers and numbered list markers
  text = text.replace(/^\s*[*•+–—]\s+/gm, '')
  text = text.replace(/^\s*\d+[.)]\s+/gm, '')

  // 13. ABSOLUTE ASTERISK STRIPPING: Eliminate ANY remaining asterisks globally
  // This guarantees TTS engines will never speak the word "asterisk"
  text = text.replace(/\*/g, '')

  // 14. Intelligently format line transitions (titles, headings, bullet lines)
  // Ensures titles transition into paragraphs with a natural single pause, without double dots or awkward silences
  const rawLines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)

  const formattedLines: string[] = []
  for (const line of rawLines) {
    if (/[.?!:;,—]$/.test(line)) {
      formattedLines.push(line)
    } else {
      formattedLines.push(`${line}.`)
    }
  }
  text = formattedLines.join(' ')

  // 15. Normalize punctuation and eliminate duplicate punctuation sequences
  text = text.replace(/([:;,—])\s*[.]+/g, '$1')
  text = text.replace(/\.{2,}/g, '.')
  text = text.replace(/([.?!])\s*([.?!])+/g, '$1')
  text = text.replace(/\s+([.,?!:;])/g, '$1')
  text = text.replace(/\s+/g, ' ')
  text = text.replace(/^[,.:;—\s]+/, '')

  return text.trim()
}

export const speechService = new SpeechService()
