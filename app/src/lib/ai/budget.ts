// Small, deterministic token-budget helpers used before any request leaves
// the app. The estimate is intentionally conservative for mixed PDF text.

export const TOKEN_BUDGETS = {
  selection: 4000,
  selectionContext: 600,
  chapter: 3000,
  quiz: 2000,
  default: 4000,
} as const

export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4))
}

export function trimToTokens(text: string, maxTokens: number): string {
  const maxChars = Math.max(0, maxTokens * 4)
  if (text.length <= maxChars) return text
  const clipped = text.slice(0, maxChars)
  const boundary = clipped.lastIndexOf(' ')
  return `${clipped.slice(0, boundary > maxChars * 0.7 ? boundary : maxChars).trim()}…`
}

export function firstAndLastSlices(text: string, maxTokens: number): string {
  if (estimateTokens(text) <= maxTokens) return text
  const half = Math.max(1, Math.floor(maxTokens / 2))
  return `${trimToTokens(text, half)}\n[…]\n${trimToTokens(text.slice(-half * 4), half)}`
}

export function compactExcerpt(text: string, maxTokens: number): string {
  return trimToTokens(text.replace(/\s+/g, ' ').trim(), maxTokens)
}
