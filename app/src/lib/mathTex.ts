import katex from 'katex'

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'math'; value: string; display: boolean }

const LATEX_SIGNAL =
  /\\[a-zA-Z]+|[_^]|[{}]|=|\+|\*|\/|<|>|\||~|\(|\)|\[|\]|%|[×÷≤≥≠≈±∓·∞∑∏∫∂∇∈∉⊂⊆∪∩→←⇒⇔·√]/

const PROSE = /\b[A-Za-z]{3,}\b[\s,]+\b[A-Za-z]{3,}\b/
const PURE_NUMBER = /^[+-]?\d[\d,.]*$/
const CURRENCY_PATTERN = /^\d+(?:[.,]\d+)?(?:\s*(?:dollars?|cents?|USD|EUR|GBP))?$/i
const SHORT_IDENT = /^[A-Za-z]\w{0,3}$/
const OPERATOR_NAME =
  /(?<!\\(?:operatorname|mathrm|text)\s*\{\s*)\b(softmax|Softmax|Concat|Attention|MultiHead|LayerNorm|Sublayer|FFN|ReLU|GELU|LogSoftmax|MatMul|Embedding)\b(?!\s*\})/g

const UNICODE_MATH_MAP: [RegExp, string][] = [
  [/×/g, '\\times '],
  [/÷/g, '\\div '],
  [/≤/g, '\\le '],
  [/≥/g, '\\ge '],
  [/≠/g, '\\neq '],
  [/≈/g, '\\approx '],
  [/±/g, '\\pm '],
  [/∓/g, '\\mp '],
  [/·/g, '\\cdot '],
  [/∞/g, '\\infty '],
  [/∑/g, '\\sum '],
  [/∏/g, '\\prod '],
  [/∫/g, '\\int '],
  [/∂/g, '\\partial '],
  [/∇/g, '\\nabla '],
  [/∈/g, '\\in '],
  [/∉/g, '\\notin '],
  [/⊂/g, '\\subset '],
  [/⊆/g, '\\subseteq '],
  [/∪/g, '\\cup '],
  [/∩/g, '\\cap '],
  [/→/g, '\\to '],
  [/←/g, '\\leftarrow '],
  [/⇒/g, '\\implies '],
  [/⇔/g, '\\iff '],
  [/√\s*\(([^()]+)\)/g, '\\sqrt{$1}'],
  [/√\s*\{([^}]+)\}/g, '\\sqrt{$1}'],
  [/√\s*([a-zA-Z0-9]+)/g, '\\sqrt{$1}'],
  [/√/g, '\\surd '],
  [/₀/g, '_0'], [/₁/g, '_1'], [/₂/g, '_2'], [/₃/g, '_3'], [/₄/g, '_4'],
  [/₅/g, '_5'], [/₆/g, '_6'], [/₇/g, '_7'], [/₈/g, '_8'], [/₉/g, '_9'],
  [/ᵢ/g, '_i'], [/ⱼ/g, '_j'], [/ₖ/g, '_k'], [/ₙ/g, '_n'], [/ₘ/g, '_m'], [/ₜ/g, '_t'],
  [/⁰/g, '^0'], [/¹/g, '^1'], [/²/g, '^2'], [/³/g, '^3'], [/⁴/g, '^4'],
  [/⁵/g, '^5'], [/⁶/g, '^6'], [/⁷/g, '^7'], [/⁸/g, '^8'], [/⁹/g, '^9'],
  [/ⁿ/g, '^n'], [/ⁱ/g, '^i'], [/ᵀ/g, '^T'],
  [/α/g, '\\alpha '], [/β/g, '\\beta '], [/γ/g, '\\gamma '], [/δ/g, '\\delta '],
  [/ε/g, '\\epsilon '], [/θ/g, '\\theta '], [/λ/g, '\\lambda '], [/μ/g, '\\mu '],
  [/π/g, '\\pi '], [/σ/g, '\\sigma '], [/τ/g, '\\tau '], [/φ/g, '\\phi '],
  [/ω/g, '\\omega '], [/Δ/g, '\\Delta '], [/Σ/g, '\\Sigma '], [/Ω/g, '\\Omega '],
]

export function looksLikeMath(inner: string): boolean {
  const t = inner.trim()
  if (!t) return false
  if (/\n/.test(t)) return false
  if (PURE_NUMBER.test(t)) return false
  if (CURRENCY_PATTERN.test(t)) return false

  // Strip text / operator blocks before testing for English prose:
  // e.g. \text{total revenue}, \mathrm{Loss}, \operatorname{Softmax}
  const strippedProse = t
    .replace(/\\(?:text|mathrm|mathbf|mathit|operatorname)\s*\{[^}]*\}/g, '')
    .trim()

  // If after stripping text blocks, we have strong LaTeX signals or operators, it's math
  if (LATEX_SIGNAL.test(t)) {
    // If stripped of \text{...}, check if there's still plain prose with no math symbols
    if (
      strippedProse &&
      PROSE.test(strippedProse) &&
      !/[=_+*\/<>^~\\|\-×÷≤≥≠≈±∓·∞∑∏∫∂∇∈∉⊂⊆∪∩→←⇒⇔√]/.test(strippedProse)
    ) {
      return false
    }
    return true
  }

  if (PROSE.test(t)) return false
  if (SHORT_IDENT.test(t)) return true
  if (/^[A-Za-z](?:_\{?[A-Za-z0-9]+\}?)?$/.test(t)) return true
  return false
}

export function normalizeMath(tex: string, display = false): string {
  let s = tex.replace(/\*\*/g, '').replace(/\r\n/g, '\n').trim()

  for (const [re, replacement] of UNICODE_MATH_MAP) {
    s = s.replace(re, replacement)
  }

  s = s.replace(/\\sqrt\s*\(([^()]*)\)/g, (_m, inner: string) => `\\sqrt{${inner.trim()}}`)
  s = s.replace(/\\frac\s*\(([^()]*)\)\s*\(([^()]*)\)/g, (_m, a: string, b: string) => `\\frac{${a.trim()}}{${b.trim()}}`)
  s = s.replace(/\bd_\{?model\}?/g, 'd_{\\text{model}}')
  s = s.replace(OPERATOR_NAME, (m) => `\\operatorname{${m}}`)
  s = s.replace(/(?<!\\)\b(max|min)\b/g, '\\$1')

  if (display) {
    const hasEnvironment = /\\begin\{(?:aligned|align|gather|matrix|pmatrix|bmatrix|vmatrix|cases|array)\}/.test(s)
    if (!hasEnvironment && (s.includes('&=') || s.includes('\\\\'))) {
      s = `\\begin{aligned}\n${s}\n\\end{aligned}`
    }
  }
  return s
}

export function renderMathHtml(math: string, display = false): string {
  const source = normalizeMath(math, display)
  if (!source) return ''
  try {
    return katex.renderToString(source, { displayMode: display, throwOnError: true, strict: false })
  } catch {
    try {
      return katex.renderToString(source, {
        displayMode: display,
        throwOnError: false,
        strict: false,
        errorColor: 'var(--tw-amber-600, #d97706)',
      })
    } catch {
      return `<code class="math-fallback">${escapeHtml(display ? `$$${source}$$` : `$${source}$`)}</code>`
    }
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function findClosing(text: string, open: string, close: string, from: number): number {
  if (open === close) {
    const idx = text.indexOf(close, from)
    return idx
  }
  let depth = 0
  for (let i = from; i < text.length; i++) {
    if (text.startsWith(open, i)) { depth++; i += open.length - 1; continue }
    if (text.startsWith(close, i)) {
      if (depth === 0) return i
      depth--
      i += close.length - 1
      continue
    }
  }
  return -1
}

export function segmentMath(input: string): MathSegment[] {
  const text = input ?? ''
  const out: MathSegment[] = []
  let buf = ''
  let i = 0
  const n = text.length

  const flush = () => {
    if (buf) {
      out.push({ type: 'text', value: buf })
      buf = ''
    }
  }

  while (i < n) {
    if (text.startsWith('```', i)) {
      const end = text.indexOf('```', i + 3)
      const stop = end === -1 ? n : end + 3
      buf += text.slice(i, stop)
      i = stop
      continue
    }

    if (text[i] === '`') {
      const end = text.indexOf('`', i + 1)
      const stop = end === -1 ? i + 1 : end + 1
      buf += text.slice(i, stop)
      i = stop
      continue
    }

    if (text[i] === '\\' && text[i + 1] === '$') {
      buf += '$'
      i += 2
      continue
    }

    if (text.startsWith('$$', i)) {
      const end = findClosing(text, '$$', '$$', i + 2)
      flush()
      out.push({ type: 'math', display: true, value: text.slice(i + 2, end === -1 ? n : end) })
      i = end === -1 ? n : end + 2
      continue
    }

    if (text.startsWith('\\[', i)) {
      const end = findClosing(text, '\\[', '\\]', i + 2)
      flush()
      out.push({ type: 'math', display: true, value: text.slice(i + 2, end === -1 ? n : end) })
      i = end === -1 ? n : end + 2
      continue
    }

    if (text.startsWith('\\(', i)) {
      const end = findClosing(text, '\\(', '\\)', i + 2)
      if (end !== -1) {
        flush()
        out.push({ type: 'math', display: false, value: text.slice(i + 2, end) })
        i = end + 2
        continue
      }
    }

    if (text[i] === '$') {
      const end = text.indexOf('$', i + 1)
      if (end !== -1) {
        const rawInner = text.slice(i + 1, end)
        const inner = rawInner.trim()
        if (!rawInner.includes('\n') && inner.length > 0 && looksLikeMath(inner)) {
          flush()
          out.push({ type: 'math', display: false, value: inner })
          i = end + 1
          continue
        }
      }
    }

    buf += text[i]
    i++
  }

  flush()
  return out
}

const BARE_LATEX =
  /\\(?:text|operatorname|mathrm|mathbf|mathbb|mathcal|frac|dfrac|tfrac|sqrt|hat|bar|vec|dot|ddot|begin|end)\b|\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|hbar|infty|partial|nabla|sum|int|prod|pm|mp|times|cdot|div|approx|neq|le|ge|ll|gg|notin|subset|subseteq|cup|cap|to|leftarrow|rightarrow|Rightarrow|Leftrightarrow|iff|implies|dots|cdots|ldots|begin|end)\b/

export function segmentBareLatex(input: string): MathSegment[] {
  const segments = segmentMath(input)
  const out: MathSegment[] = []
  for (const seg of segments) {
    if (seg.type === 'math' || !BARE_LATEX.test(seg.value)) {
      out.push(seg)
      continue
    }
    const re = new RegExp(
      '(?:\\\\(?:text|operatorname|mathrm|mathbf|mathbb|mathcal|frac|dfrac|tfrac|sqrt|hat|bar|vec|dot|ddot|begin|end)\\s*\\{[^{}]*\\}(?:\\s*[\\[\\(][^\\]\\)]*[\\]\\)])?(?:\\s*[_^]\\s*\\{?[^{}\\s]+\\}?)?|\\\\(?:left|right)\\s*[\\[\\(]?[^\\s]*|\\\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|hbar|infty|partial|nabla|sum|int|prod|pm|mp|times|cdot|div|approx|neq|le|ge|ll|gg|notin|subset|subseteq|cup|cap|to|leftarrow|rightarrow|Rightarrow|Leftrightarrow|iff|implies|dots|cdots|ldots|begin|end)\\b(?:\\s*[\\^_]\\s*\\{?[^{}\\s,]+\\}?)?)',
      'g',
    )
    let last = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(seg.value)) !== null) {
      if (m.index > last) out.push({ type: 'text', value: seg.value.slice(last, m.index) })
      out.push({ type: 'math', display: false, value: m[0] })
      last = m.index + m[0].length
    }
    if (last < seg.value.length) out.push({ type: 'text', value: seg.value.slice(last) })
  }
  return out
}

export function renderMathSegmentsToHtml(
  segments: MathSegment[],
  wrapText: (value: string) => string = escapeHtml,
): string {
  return segments
    .map((seg) => (seg.type === 'math' ? renderMathHtml(seg.value, seg.display) : wrapText(seg.value)))
    .join('')
}