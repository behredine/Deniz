// Text-to-Speech utility leveraging browser / WebView2 Web Speech API.
// Tuned for natural, warm, human-like voice synthesis with user speed selection,
// natural sentence pacing, and elimination of robotic / scary voice artifacts.

export const SPEECH_RATES = [1.0, 1.25, 1.5, 1.75, 2.0] as const
export type SpeechRate = (typeof SPEECH_RATES)[number]

export interface FormattedVoice {
  voiceURI: string
  name: string
  displayName: string
  lang: string
  isNatural: boolean
  isRecommended: boolean
  score: number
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

function scoreVoice(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase()
  const lang = v.lang.toLowerCase()

  // Heavy penalties for robotic legacy desktop voices (e.g. David, Hazel) that sound like scary voice disguisers
  if (name.includes('david')) return -200
  if (name.includes('hazel')) return -100
  if (name.includes('desktop') && !name.includes('zira')) return -50

  let score = 0
  // English preference
  if (lang.startsWith('en')) score += 50
  if (lang.includes('en-us') || lang.includes('en_us')) score += 30
  if (lang.includes('en-gb') || lang.includes('en_gb')) score += 15

  // Neural / Natural Edge & Cloud voices
  if (name.includes('natural')) score += 300
  if (name.includes('online')) score += 200
  if (name.includes('neural')) score += 200
  if (name.includes('jenny')) score += 250
  if (name.includes('aria')) score += 250
  if (name.includes('guy')) score += 220
  if (name.includes('sonia')) score += 200
  if (name.includes('christopher') || name.includes('eric')) score += 180

  // Modern clean OS voices
  if (name.includes('google')) score += 150
  if (name.includes('zira')) score += 160 // Microsoft Zira Desktop is clear, pleasant, and natural on Windows
  if (name.includes('samantha') || name.includes('karen') || name.includes('daniel')) score += 140

  return score
}

export function getFriendlyVoiceName(v: SpeechSynthesisVoice): { displayName: string; isNatural: boolean; isRecommended: boolean } {
  const name = v.name
  const isNatural = /natural|neural|online/i.test(name)
  let displayName = name

  // Clean common prefixes
  displayName = displayName.replace(/^Microsoft\s+/i, '')
  displayName = displayName.replace(/\s+Online\s+\(Natural\)/i, ' (Natural)')
  displayName = displayName.replace(/\s+Desktop/i, '')
  displayName = displayName.replace(/\s+-\s+English.*$/i, '')

  const isRecommended = isNatural || /jenny|aria|guy|zira|google|samantha/i.test(name)
  if (isNatural) {
    displayName = `✨ ${displayName}`
  } else if (/zira/i.test(name)) {
    displayName = `🌟 ${displayName} (Clear US)`
  }

  return { displayName, isNatural, isRecommended }
}

class SpeechService {
  private activeId: string | null = null
  private rate: number = 1.25
  private selectedVoiceURI: string = ''
  private onStateChangeListeners: Set<(state: SpeechState) => void> = new Set()
  private sentences: string[] = []
  private currentSentenceIndex: number = 0
  private voices: SpeechSynthesisVoice[] = []
  private isSpeakingFlag: boolean = false
  private isPausedFlag: boolean = false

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
        }
      } catch {}

      if ('speechSynthesis' in window) {
        this.loadVoices()
        window.speechSynthesis.onvoiceschanged = () => {
          this.loadVoices()
        }
      }
    }
  }

  private loadVoices() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    this.voices = window.speechSynthesis.getVoices()
    this.notify()
  }

  public getAvailableVoices(): FormattedVoice[] {
    const list = this.voices.length > 0 ? this.voices : (typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis.getVoices() : [])
    return list
      .map((v) => {
        const { displayName, isNatural, isRecommended } = getFriendlyVoiceName(v)
        const score = scoreVoice(v)
        return {
          voiceURI: v.voiceURI || v.name,
          name: v.name,
          displayName,
          lang: v.lang,
          isNatural,
          isRecommended,
          score,
        }
      })
      .sort((a, b) => b.score - a.score)
  }

  public getBestVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null
    const voices = this.voices.length > 0 ? this.voices : window.speechSynthesis.getVoices()
    if (!voices.length) return null

    // 1. Explicit user selection
    if (this.selectedVoiceURI) {
      const match = voices.find((v) => v.voiceURI === this.selectedVoiceURI || v.name === this.selectedVoiceURI)
      if (match) return match
    }

    // 2. Score and pick the most natural voice
    const ranked = [...voices].sort((a, b) => scoreVoice(b) - scoreVoice(a))
    return ranked[0] ?? null
  }

  public getRate(): number {
    return this.rate
  }

  public setRate(newRate: number) {
    this.rate = Math.min(2.5, Math.max(0.5, newRate))
    try {
      localStorage.setItem(STORAGE_KEY_RATE, String(this.rate))
    } catch {}
    this.notify()

    // If currently speaking, restart current queue from the current sentence at new rate
    if (this.isSpeakingFlag && !this.isPausedFlag && this.sentences.length > 0 && this.activeId) {
      this.playSentenceAt(this.currentSentenceIndex)
    }
  }

  public getVoiceURI(): string {
    return this.selectedVoiceURI
  }

  public setVoiceURI(uri: string) {
    this.selectedVoiceURI = uri
    try {
      localStorage.setItem(STORAGE_KEY_VOICE, uri)
    } catch {}
    this.notify()

    if (this.isSpeakingFlag && !this.isPausedFlag && this.sentences.length > 0 && this.activeId) {
      this.playSentenceAt(this.currentSentenceIndex)
    }
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  }

  public isSpeaking(): boolean {
    if (!this.isSupported()) return false
    return this.isSpeakingFlag && !this.isPausedFlag
  }

  public isPaused(): boolean {
    if (!this.isSupported()) return false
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
    if (!this.isSupported()) return
    window.speechSynthesis.cancel()
    this.activeId = null
    this.sentences = []
    this.currentSentenceIndex = 0
    this.isSpeakingFlag = false
    this.isPausedFlag = false
    this.notify()
  }

  public pause(): void {
    if (!this.isSupported()) return
    if (this.isSpeakingFlag && !this.isPausedFlag) {
      window.speechSynthesis.pause()
      this.isPausedFlag = true
      this.notify()
    }
  }

  public resume(): void {
    if (!this.isSupported()) return
    if (this.isPausedFlag) {
      window.speechSynthesis.resume()
      this.isPausedFlag = false
      this.notify()
    }
  }

  /**
   * Speak markdown content under a given ID (e.g. message ID).
   * Toggles pause/resume if clicking the same message.
   */
  public speak(id: string, markdown: string, customRate?: number, customVoiceURI?: string): void {
    if (!this.isSupported()) return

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
      this.selectedVoiceURI = customVoiceURI
    }

    const cleanText = prepareTextForSpeech(markdown)
    if (!cleanText.trim()) return

    this.sentences = splitIntoSentences(cleanText)
    if (this.sentences.length === 0) return

    this.activeId = id
    this.currentSentenceIndex = 0
    this.isSpeakingFlag = true
    this.isPausedFlag = false
    this.notify()

    this.playSentenceAt(0)
  }

  private playSentenceAt(index: number) {
    if (!this.isSupported() || !this.activeId) return
    if (index >= this.sentences.length) {
      // Completed all sentences
      this.stop()
      return
    }

    window.speechSynthesis.cancel()

    this.currentSentenceIndex = index
    const sentence = this.sentences[index]
    const utterance = new SpeechSynthesisUtterance(sentence)

    const voice = this.getBestVoice()
    if (voice) {
      utterance.voice = voice
    }

    utterance.rate = this.rate
    // Natural human pitch: 1.05 gives open, friendly, crisp articulation
    utterance.pitch = 1.05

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
      // Play next sentence
      this.playSentenceAt(index + 1)
    }

    utterance.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.warn('Speech error:', e)
      }
      if (!this.activeId) return
      // Advance to next sentence on transient error
      this.playSentenceAt(index + 1)
    }

    window.speechSynthesis.speak(utterance)
  }
}

function splitIntoSentences(text: string): string[] {
  // Split on sentence boundaries (. ! ?) while keeping chunks coherent and concise
  const raw = text.split(/(?<=[.!?])\s+/)
  const chunks: string[] = []
  let current = ''

  for (const part of raw) {
    const trimmed = part.trim()
    if (!trimmed) continue
    if ((current + ' ' + trimmed).length > 250 && current.length > 0) {
      chunks.push(current.trim())
      current = trimmed
    } else {
      current = current ? current + ' ' + trimmed : trimmed
    }
  }

  if (current.trim()) {
    chunks.push(current.trim())
  }
  return chunks.length > 0 ? chunks : [text]
}

export function prepareTextForSpeech(markdown: string): string {
  let text = markdown

  // 1. Remove code blocks completely (do not say "code block omitted")
  text = text.replace(/```[\s\S]*?```/g, '. Here is a code example. ')

  // 2. Remove display math blocks (do not say "equation omitted")
  text = text.replace(/\$\$[\s\S]*?\$\$/g, '. ')
  text = text.replace(/\\\[[\s\S]*?\\\]/g, '. ')

  // 3. Remove inline math
  text = text.replace(/\\\([\s\S]*?\\\)/g, ' formula ')
  text = text.replace(/\$([^\n$]+)\$/g, ' $1 ')

  // 4. Remove Markdown images and clean links
  text = text.replace(/!\[.*?\]\(.*?\)/g, '')
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

  // 5. Remove HTML tags
  text = text.replace(/<[^>]*>/g, '')

  // 6. Clean headings and blockquotes
  text = text.replace(/^#{1,6}\s+/gm, '')
  text = text.replace(/^>\s*/gm, '')

  // 7. Remove study callout labels / emojis so it sounds like a human speaking
  text = text.replace(/\*\*(?:key concept|definition|theorem|principle|worked example|example|intuition|mental model|warning|caution|takeaway|key takeaway|study note):\*\*/gi, '')
  text = text.replace(/[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '') // Emojis

  // 8. Markdown formatting: bold, italic, strikethrough, backticks
  text = text.replace(/(\*\*|__)(.*?)\1/g, '$2')
  text = text.replace(/(\*|_)(.*?)\1/g, '$2')
  text = text.replace(/~~(.*?)~~/g, '$1')
  text = text.replace(/`([^`]+)`/g, '$1')

  // 9. Conversational expansions for natural speech
  text = text.replace(/\be\.g\.,?\s*/gi, 'for example, ')
  text = text.replace(/\bi\.e\.,?\s*/gi, 'that is, ')
  text = text.replace(/\betc\.\s*/gi, 'etcetera. ')
  text = text.replace(/\bvs\.?\s*/gi, 'versus ')
  text = text.replace(/\bw\/\s*/gi, 'with ')
  text = text.replace(/\bw\/o\s*/gi, 'without ')
  text = text.replace(/\s*&\s*/g, ' and ')
  text = text.replace(/(\d+)%/g, '$1 percent')

  // 10. Bullets & list numbers -> clean speech flow with natural pauses
  text = text.replace(/^[*•+-]\s+/gm, '. ')
  text = text.replace(/^\d+[.)]\s+/gm, '. ')

  // 11. Normalize whitespace & punctuation
  text = text.replace(/[ \t]+/g, ' ')
  text = text.replace(/\n+/g, '. ')
  text = text.replace(/\.{2,}/g, '.')
  text = text.replace(/([.?!])\s*([.?!])/g, '$1')
  text = text.replace(/\s+([.,?!])/g, '$1')

  return text.trim()
}

export const speechService = new SpeechService()
