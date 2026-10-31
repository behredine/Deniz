/**
 * Regression suite for the `/note` response handling.
 *
 * Local models answer a schema-constrained request in several malformed ways -
 * most commonly by wrapping the whole JSON object in an extra pair of quotes,
 * or by replying with a bare keyword list instead of a note. Each shape below
 * reproduced the "a list of words inside quotation marks" symptom, so they are
 * the guard against that coming back.
 *
 * Run with: npm run test:note
 */
import { extractJsonBlock, validateNoteGen } from '../ai/schemas'

interface NoteCase {
  name: string
  /** Raw text as the model returned it. */
  response: string
  /** Substrings that must appear in the resulting note content. */
  expectContent?: string[]
  /** Substrings that must never appear in the resulting note content. */
  expectNotContent?: string[]
  expectTitle?: string
}

export const NOTE_CASES: NoteCase[] = [
  {
    name: 'well formed object',
    response: '{"title":"Transformer Architecture","content":"It uses self-attention to process sequences in parallel."}',
    expectTitle: 'Transformer Architecture',
    expectContent: ['self-attention'],
  },
  {
    // The exact shape qwen2.5:3b returns: whole object wrapped in quotes.
    name: 'object wrapped in outer quotes',
    response:
      '"{ \\"title\\": \\"Transformer Architecture\\", \\"content\\": \\"It uses self-attention to process sequences in parallel.\\" }"',
    expectTitle: 'Transformer Architecture',
    expectContent: ['self-attention'],
    expectNotContent: ['\\"'],
  },
  {
    name: 'double encoded object',
    response: '"{\\"title\\":\\"Attention\\",\\"content\\":\\"Self-attention weighs every position.\\"}"',
    expectTitle: 'Attention',
    expectContent: ['Self-attention'],
  },
  {
    name: 'fenced json',
    response: '```json\n{"title":"Fenced","content":"Self-attention weighs every position in the sequence."}\n```',
    expectTitle: 'Fenced',
    expectContent: ['Self-attention weighs every position'],
  },
  {
    name: 'markdown response',
    response: '# Attention\n\nSelf-attention weighs every position in the sequence.',
    expectTitle: 'Attention',
    expectContent: ['Self-attention'],
  },
  {
    // Object using different key names: salvage instead of dumping raw JSON.
    name: 'object with alternate keys',
    response: '{"topic":"Neural Networks","summary":"A network of connected units learns mappings."}',
    expectTitle: 'Neural Networks',
    expectContent: ['connected units'],
    expectNotContent: ['{"topic"'],
  },
  {
    // Keyword list instead of a note: must become a readable note, never a
    // bracketed list of quoted strings.
    name: 'json array of keywords',
    response: '["self-attention", "positional encoding", "encoder", "decoder"]',
    expectContent: ['self-attention', 'positional encoding'],
    expectNotContent: ['["', '"]'],
  },
  {
    name: 'quoted keyword list',
    response: '"self-attention, positional encoding, encoder, decoder"',
    expectContent: ['self-attention', 'positional encoding'],
    expectNotContent: ['"'],
  },
  {
    name: 'comma separated keywords',
    response: 'self-attention, positional encoding, encoder, decoder',
    expectContent: ['self-attention', 'positional encoding'],
  },
  {
    name: 'truncated long json object',
    response: '{"title":"Raft Consensus Algorithm","content":"# Mechanics\\n\\nRaft divides consensus into leader election, log replication, and safety. When a leader fails, nodes transition to candidates and increment the current term.',
    expectTitle: 'Raft Consensus Algorithm',
    expectContent: ['Raft divides consensus into leader election', 'increment the current term'],
  },
  {
    name: 'extensive long technical note with code',
    response: '{"title":"React Reconciliation","content":"# Reconciliation Process\\n\\nReact uses a virtual DOM diffing algorithm with O(n) heuristic complexity.\\n\\n```typescript\\nfunction diff(oldTree, newTree) {\\n  return patches;\\n}\\n```\\n\\n> 💡 **Takeaway:** Never mutate state directly."}',
    expectTitle: 'React Reconciliation',
    expectContent: ['virtual DOM diffing algorithm', 'function diff', 'Never mutate state directly'],
  },
]

export interface NoteTestResult {
  name: string
  title: string
  content: string
  failures: string[]
}

export function runNoteTests(): NoteTestResult[] {
  return NOTE_CASES.map((testCase) => {
    const failures: string[] = []
    const parsed = extractJsonBlock(testCase.response)
    const { data } = validateNoteGen(parsed, testCase.response)
    const content = data.content ?? ''

    if (!content.trim()) failures.push('note content is empty')
    if (content.trim().length < 20) failures.push(`note content suspiciously short: ${JSON.stringify(content)}`)

    // The reported bug: the note body is a quoted string or a bracketed list.
    const t = content.trim()
    if (/^".*"$/.test(t) || /^'.*'$/.test(t)) {
      failures.push('note content is wrapped in quotation marks')
    }
    if (/^\[.*\]$/.test(t)) {
      failures.push('note content is a raw bracketed list')
    }

    for (const needle of testCase.expectContent ?? []) {
      if (!content.includes(needle)) failures.push(`missing expected content ${JSON.stringify(needle)}`)
    }
    for (const needle of testCase.expectNotContent ?? []) {
      if (content.includes(needle)) failures.push(`unexpected content ${JSON.stringify(needle)}`)
    }
    if (testCase.expectTitle && data.title !== testCase.expectTitle) {
      failures.push(`title was ${JSON.stringify(data.title)}, expected ${JSON.stringify(testCase.expectTitle)}`)
    }

    return { name: testCase.name, title: data.title, content, failures }
  })
}

export function summariseNoteTests(results: NoteTestResult[]): string {
  const failed = results.filter((r) => r.failures.length > 0)
  const lines = results.map((r) => {
    if (r.failures.length === 0) return `PASS  ${r.name}`
    return `FAIL  ${r.name}\n      ${r.failures.join('\n      ')}\n      content: ${JSON.stringify(r.content.slice(0, 120))}`
  })
  lines.push('', `${results.length} cases, ${failed.length} failing`)
  return lines.join('\n')
}