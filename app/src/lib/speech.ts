// Text-to-Speech utility leveraging browser / WebView2 native Web Speech API.
// Strips markdown, LaTeX, and code artifacts so spoken audio sounds natural.

class SpeechService {
  public currentUtterance: SpeechSynthesisUtterance | null = null
  private activeId: string | null = null
  private onStateChangeListeners: Set<(activeId: string | null, isSpeaking: boolean, isPaused: boolean) => void> = new Set()

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Warm up voices
      window.speechSynthesis.onvoiceschanged = () => {
        // Voice list ready
      }
    }
  }

  public subscribe(listener: (activeId: string | null, isSpeaking: boolean, isPaused: boolean) => void) {
    this.onStateChangeListeners.add(listener)
    listener(this.activeId, this.isSpeaking(), this.isPaused())
    return () => {
      this.onStateChangeListeners.delete(listener)
    }
  }

  private notify() {
    const speaking = this.isSpeaking()
    const paused = this.isPaused()
    this.onStateChangeListeners.forEach((fn) => fn(this.activeId, speaking, paused))
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window
  }

  public isSpeaking(): boolean {
    if (!this.isSupported()) return false
    return window.speechSynthesis.speaking && !window.speechSynthesis.paused
  }

  public isPaused(): boolean {
    if (!this.isSupported()) return false
    return window.speechSynthesis.paused
  }

  public getActiveId(): string | null {
    return this.activeId
  }

  public stop(): void {
    if (!this.isSupported()) return
    window.speechSynthesis.cancel()
    this.currentUtterance = null
    this.activeId = null
    this.notify()
  }

  public pause(): void {
    if (!this.isSupported()) return
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause()
      this.notify()
    }
  }

  public resume(): void {
    if (!this.isSupported()) return
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume()
      this.notify()
    }
  }

  /**
   * Speak markdown content under a given ID (e.g. message ID).
   * If the same message is already speaking, toggles pause/resume.
   * If a different message is spoken, cancels current and starts new.
   */
  public speak(id: string, markdown: string, rate: number = 1.0): void {
    if (!this.isSupported()) return

    // If currently playing this specific message, handle pause/resume toggle
    if (this.activeId === id) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume()
        this.notify()
        return
      } else if (window.speechSynthesis.speaking) {
        window.speechSynthesis.pause()
        this.notify()
        return
      }
    }

    // Stop any existing speech
    this.stop()

    const cleanText = prepareTextForSpeech(markdown)
    if (!cleanText.trim()) return

    const utterance = new SpeechSynthesisUtterance(cleanText)
    utterance.rate = rate
    utterance.pitch = 1.0

    // Pick best available English voice or system default
    const voices = window.speechSynthesis.getVoices()
    if (voices.length > 0) {
      // Prefer Microsoft Natural or Edge voices on Windows (e.g. Jenny, Guy, Aria, David)
      const preferred = voices.find(
        (v) =>
          (v.name.includes('Natural') || v.name.includes('Jenny') || v.name.includes('Guy') || v.name.includes('Online')) &&
          v.lang.startsWith('en'),
      ) || voices.find((v) => v.lang.startsWith('en') && !v.name.includes('Google')) || voices.find((v) => v.lang.startsWith('en'))
      if (preferred) {
        utterance.voice = preferred
      }
    }

    this.activeId = id
    this.currentUtterance = utterance

    utterance.onstart = () => {
      this.notify()
    }

    utterance.onpause = () => {
      this.notify()
    }

    utterance.onresume = () => {
      this.notify()
    }

    utterance.onend = () => {
      if (this.activeId === id) {
        this.activeId = null
        this.currentUtterance = null
      }
      this.notify()
    }

    utterance.onerror = (e) => {
      // In Chromium/WebView2, cancelling speech synthesis generates an 'interrupted' or 'canceled' error
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        console.warn('SpeechSynthesis error:', e)
      }
      if (this.activeId === id) {
        this.activeId = null
        this.currentUtterance = null
      }
      this.notify()
    }

    window.speechSynthesis.speak(utterance)
    this.notify()
  }
}

/**
 * Strips code blocks, LaTeX, markdown formatting, bullet symbols, etc.
 * to produce conversational, natural-sounding plain text.
 */
export function prepareTextForSpeech(markdown: string): string {
  let text = markdown

  // 1. Remove code blocks ```...```
  text = text.replace(/```[\s\S]*?```/g, ' [code block omitted] ')

  // 2. Remove display math blocks $$...$$ or \[...\]
  text = text.replace(/\$\$[\s\S]*?\$\$/g, ' [equation omitted] ')
  text = text.replace(/\\\[[\s\S]*?\\\]/g, ' [equation omitted] ')

  // 3. Remove inline math $...$ or \(...\)
  text = text.replace(/\\\([\s\S]*?\\\)/g, ' [formula] ')
  text = text.replace(/\$([^\n$]+)\$/g, ' $1 ')

  // 4. Remove Markdown images ![alt](url) -> ""
  text = text.replace(/!\[.*?\]\(.*?\)/g, '')

  // 5. Replace Markdown links [text](url) -> text
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

  // 6. Remove headings (#, ##, ###)
  text = text.replace(/^#{1,6}\s+/gm, '')

  // 7. Remove blockquote markers >
  text = text.replace(/^>\s*/gm, '')

  // 8. Remove callout prefixes (e.g. **Definition:**, **Takeaway:**)
  text = text.replace(/\*\*(?:key concept|definition|theorem|principle|worked example|example|intuition|mental model|warning|caution|takeaway|key takeaway):\*\*/gi, '')

  // 9. Remove bold / italics / strikethrough
  text = text.replace(/(\*\*|__)(.*?)\1/g, '$2')
  text = text.replace(/(\*|_)(.*?)\1/g, '$2')
  text = text.replace(/~~(.*?)~~/g, '$1')

  // 10. Remove inline code backticks `code`
  text = text.replace(/`([^`]+)`/g, '$1')

  // 11. Normalize bullet points
  text = text.replace(/^[*•+-]\s+/gm, '')
  text = text.replace(/^\d+[.)]\s+/gm, '')

  // 12. Normalize multiple newlines and spaces
  text = text.replace(/\n{2,}/g, '. ')
  text = text.replace(/\n/g, ' ')
  text = text.replace(/\s{2,}/g, ' ')

  return text.trim()
}

export const speechService = new SpeechService()
