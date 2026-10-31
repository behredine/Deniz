// Model router — picks cheap/fast models for simple tasks and
// higher-quality models for complex synthesis (spec §8).

import type { AIOperation, AIProviderKind } from '../../types'
import { MODEL_REGISTRY } from './providers'

export interface RoutingDecision {
  providerKind: AIProviderKind
  model: string
  tier: 'fast' | 'medium' | 'high'
  maxChunks: number
  maxContextChars: number
}

interface TierSpec {
  tier: 'fast' | 'medium' | 'high'
  maxChunks: number
  maxContextChars: number
}

const OPERATION_TIERS: Record<AIOperation, TierSpec> = {
  classify: { tier: 'fast', maxChunks: 0, maxContextChars: 2000 },
  chat: { tier: 'medium', maxChunks: 6, maxContextChars: 12000 },
  explain: { tier: 'medium', maxChunks: 8, maxContextChars: 16000 },
  summarize: { tier: 'medium', maxChunks: 10, maxContextChars: 20000 },
  quiz_gen: { tier: 'medium', maxChunks: 8, maxContextChars: 16000 },
  quiz_eval: { tier: 'fast', maxChunks: 2, maxContextChars: 4000 },
  concept_extract: { tier: 'medium', maxChunks: 10, maxContextChars: 24000 },
  concept_expand: { tier: 'medium', maxChunks: 8, maxContextChars: 16000 },
  knowledge_map: { tier: 'high', maxChunks: 8, maxContextChars: 20000 },
  comprehension: { tier: 'medium', maxChunks: 6, maxContextChars: 12000 },
  notebook: { tier: 'high', maxChunks: 12, maxContextChars: 30000 },
  note_gen: { tier: 'medium', maxChunks: 12, maxContextChars: 36000 },
  notebook_compile: { tier: 'high', maxChunks: 20, maxContextChars: 40000 },
  slide_edit: { tier: 'medium', maxChunks: 6, maxContextChars: 12000 },
  engineer_project: { tier: 'high', maxChunks: 20, maxContextChars: 40000 },
}

const TIER_MODEL_PREFERENCE: Record<'fast' | 'medium' | 'high', string[]> = {
  fast: ['gemini-2.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gpt-4o-mini', 'claude-haiku-4-5', 'llama-3.3-70b-versatile'],
  medium: ['gemini-2.5-flash-lite', 'gemini-3.1-flash-lite-preview', 'gemini-3.8-flash', 'gpt-4o-mini', 'claude-haiku-4-5'],
  high: ['gemini-3.8-flash', 'gemini-3.1-flash-lite-preview', 'gemini-2.5-flash-lite', 'claude-sonnet-4-5', 'gpt-4o'],
}

export function pickModel(op: AIOperation, providerKind: AIProviderKind, override?: string): RoutingDecision {
  const spec = OPERATION_TIERS[op]
  const modelId = override ?? TIER_MODEL_PREFERENCE[spec.tier].find((m) => {
    const entry = MODEL_REGISTRY.find((r) => r.model === m && r.provider === providerKind)
    return !!entry
  })
  return {
    providerKind,
    model: modelId ?? MODEL_REGISTRY.find((r) => r.provider === providerKind)?.model ?? (providerKind === 'custom' ? 'gemini-2.5-flash-lite' : 'gpt-4o-mini'),
    tier: spec.tier,
    maxChunks: spec.maxChunks,
    maxContextChars: spec.maxContextChars,
  }
}

export function allModelsFor(providerKind: AIProviderKind): typeof MODEL_REGISTRY {
  return MODEL_REGISTRY.filter((m) => m.provider === providerKind)
}

export function estimateCost(tokensIn: number, tokensOut: number, model: string): number {
  const entry = MODEL_REGISTRY.find((r) => r.model === model)
  if (!entry) return 0
  return (tokensIn / 1_000_000) * entry.cost_per_mtok_in + (tokensOut / 1_000_000) * entry.cost_per_mtok_out
}
