// Publication-grade Study Notebook PDF & Vector Print Engine.
// Ocean / Sea Theme ("Deniz" Motif) with Mathematically Accurate KaTeX Typesetting.
// Features:
// 1. Dual presentation layouts:
//    - 'slides' (Default): PowerPoint-inspired 16:9 widescreen / A4 landscape slide deck (1123px × 794px).
//      Large presentation typography, high-impact cards, hero math blocks, two-column grids.
//    - 'document': Classic A4 portrait study companion (794px × 1123px).
// 2. High-fidelity KaTeX rendering for explicit ($...$, $$...$$, \(...\), \[...\])
//    and unwrapped LaTeX expressions (\text{...}, \frac{...}{...}, Greek letters, operators).
// 3. Inlined KaTeX stylesheet for bulletproof offscreen and print rendering.
// 4. Ocean-inspired visual identity: soft light-blue gradients, fluid wave SVGs,
//    deep sea navy typography, azure cards, and marine teal takeaways.
// 5. Intelligent page budgeting that packs sections without slicing text or math.
// 6. Dual export paths: direct A4 PDF download (jsPDF + html2canvas) and native vector print.

import katex from 'katex'
import katexCss from 'katex/dist/katex.min.css?raw'
import type { CompiledNotebook, CompiledSection } from '../types'
import { formatDuration, detectPlatform } from './platform'

export interface NotebookPdfData {
  docTitle: string
  author?: string
  totals: { time_s: number; questions: number; pages_visited: number }
  sections: { title: string; level: number; start_page?: number }[]
  weak: {
    name: string
    confidence: number
    quiz_correct: number
    quiz_total: number
    times_asked: number
    explanations: number
    definition?: string
  }[]
  strong: { name: string }[]
  mistakes: { question: string; correct?: string }[]
  attempts: { score: number; total: number; correct: number; completed_at: string }[]
}

export interface ExportPdfOptions {
  layout?: 'slides' | 'document'
}

/**
 * Safely renders LaTeX math using KaTeX with displayMode and error recovery.
 */
export function renderMathToHtml(math: string, display = false): string {
  try {
    return katex.renderToString(math.trim(), {
      displayMode: display,
      throwOnError: false,
      strict: false,
    })
  } catch {
    return `<code class="katex-fallback">${math}</code>`
  }
}

/**
 * Parses inline math ($...$, \(...\)) and unwrapped LaTeX expressions in prose.
 */
export function parseInlineMath(text?: string): string {
  if (!text) return ''

  // If text is already converted to KaTeX HTML, avoid re-processing
  if (text.includes('class="katex"')) return text

  // 1. Preserve escaped dollars \$
  const placeholder = '___ESCAPED_DOLLAR___'
  let s = text.replace(/\\\$/g, placeholder)

  // 2. Explicit inline math $...$
  s = s.replace(/(?<!\$)\$(?!\$)(.+?)(?<!\$)\$(?!\$)/g, (_, math: string) => {
    return renderMathToHtml(math, false)
  })

  // 3. LaTeX inline delimiter \( ... \)
  s = s.replace(/\\\((.+?)\\\)/g, (_, math: string) => {
    return renderMathToHtml(math, false)
  })

  // Restore escaped dollars
  s = s.replace(new RegExp(placeholder, 'g'), '$')

  // 4. Auto-detect unwrapped LaTeX formulas (e.g. in AI notes, takeaways, or copied equations)
  if (s.includes('\\')) {
    const latexPattern =
      /(?:\\(?:text|mathrm|mathbf|mathbb|mathcal|frac|sqrt|hat|bar|vec|dot|ddot)\{[^{}]+\}(?:\([^)]*\)|_[0-9a-zA-Z]+|\^[0-9a-zA-Z]+)*|\\(?:alpha|beta|gamma|delta|epsilon|zeta|eta|theta|iota|kappa|lambda|mu|nu|xi|pi|rho|sigma|tau|upsilon|phi|chi|psi|omega|Gamma|Delta|Theta|Lambda|Xi|Pi|Sigma|Upsilon|Phi|Psi|Omega|hbar|infty|partial|nabla|sum|int|prod|pm|mp|times|cdot|div|approx|neq|le|ge|ll|gg|in|notin|subset|subseteq|cup|cap|to|leftarrow|rightarrow|Rightarrow|Leftrightarrow|iff|implies)\b(?:\s*[\^_{}()0-9a-zA-Z+-]+)*)/g

    // Only apply outside of HTML tags (<...>) to protect already-rendered markup
    s = s.replace(/(<[^>]+>)|([^<]+)/g, (_, tag, textChunk) => {
      if (tag) return tag
      if (!textChunk || !textChunk.includes('\\')) return textChunk
      return textChunk.replace(latexPattern, (m: string) => renderMathToHtml(m, false))
    })
  }

  return s
}

/**
 * Parses markdown into structured HTML with KaTeX math and active learning components.
 */
export function markdownToNotebookHtml(markdown?: string): string {
  if (!markdown) return ''

  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []

  let inCode = false
  let codeLang = ''
  let codeBuffer: string[] = []

  let inMath = false
  let mathBuffer: string[] = []

  let inList = false
  let listType: 'ul' | 'ol' = 'ul'

  let inTable = false
  let tableHeader: string[] = []
  let tableRows: string[][] = []

  const closeList = () => {
    if (inList) {
      out.push(listType === 'ul' ? '</ul>' : '</ol>')
      inList = false
    }
  }

  const closeTable = () => {
    if (inTable) {
      let html = '<div class="nb-table-wrap"><table class="nb-table"><thead><tr>'
      tableHeader.forEach((h) => {
        html += `<th>${parseInline(h)}</th>`
      })
      html += '</tr></thead><tbody>'
      tableRows.forEach((row) => {
        html += '<tr>'
        row.forEach((c) => {
          html += `<td>${parseInline(c)}</td>`
        })
        html += '</tr>'
      })
      html += '</tbody></table></div>'
      out.push(html)
      inTable = false
      tableHeader = []
      tableRows = []
    }
  }

  const parseInline = (text: string): string => {
    let s = text
    s = s.replace(/`([^`]+)`/g, '<code class="nb-inline-code">$1</code>')
    s = parseInlineMath(s)
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    return s
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const trimmed = line.trim()

    // Fenced Code Blocks ```
    if (trimmed.startsWith('```')) {
      closeList()
      closeTable()
      if (!inCode) {
        inCode = true
        codeLang = trimmed.slice(3).trim()
        codeBuffer = []
      } else {
        inCode = false
        const escaped = codeBuffer.join('\n').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        out.push(
          `<div class="nb-code-block"><div class="nb-code-header">${codeLang || 'CODE'}</div><pre><code>${escaped}</code></pre></div>`,
        )
        codeBuffer = []
      }
      continue
    }

    if (inCode) {
      codeBuffer.push(line)
      continue
    }

    // Display Math $$ ... $$ or \[ ... \]
    if (trimmed.startsWith('$$') || trimmed.startsWith('\\[')) {
      closeList()
      closeTable()
      const endMarker = trimmed.startsWith('$$') ? '$$' : '\\]'
      const startLen = 2

      if (trimmed.endsWith(endMarker) && trimmed.length > startLen) {
        const math = trimmed.slice(startLen, -endMarker.length).trim()
        out.push(`<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`)
        continue
      }
      if (!inMath) {
        inMath = true
        mathBuffer = [trimmed.slice(startLen)]
      } else {
        inMath = false
        mathBuffer.push(trimmed.slice(0, -endMarker.length))
        const math = mathBuffer.join('\n').trim()
        out.push(`<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`)
        mathBuffer = []
      }
      continue
    }

    if (inMath) {
      if (trimmed.endsWith('$$') || trimmed.endsWith('\\]')) {
        inMath = false
        const endLen = 2
        mathBuffer.push(trimmed.slice(0, -endLen))
        const math = mathBuffer.join('\n').trim()
        out.push(`<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`)
        mathBuffer = []
      } else {
        mathBuffer.push(line)
      }
      continue
    }

    // Markdown Table | col | col |
    if (trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.includes('|')) {
      closeList()
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())

      if (cells.every((c) => /^:?-+:?$/.test(c))) {
        continue // Table separator row
      }

      if (!inTable) {
        inTable = true
        tableHeader = cells
        tableRows = []
      } else {
        tableRows.push(cells)
      }
      continue
    } else {
      closeTable()
    }

    // Headings #, ##, ###
    if (trimmed.startsWith('#')) {
      closeList()
      const match = trimmed.match(/^(#{1,6})\s+(.*)$/)
      if (match) {
        const level = match[1].length
        const text = match[2]
        const cls = level === 1 ? 'nb-h1' : level === 2 ? 'nb-h2' : level === 3 ? 'nb-h3' : 'nb-h4'
        out.push(`<h${level} class="${cls}">${parseInline(text)}</h${level}>`)
        continue
      }
    }

    // Blockquotes & Active Learning Callouts
    if (trimmed.startsWith('>')) {
      closeList()
      const text = trimmed.replace(/^>\s?/, '')
      const lower = text.toLowerCase()
      let calloutType = 'default'
      let title = ''
      let bodyText = text

      if (lower.startsWith('**definition:**') || lower.startsWith('**key concept:**')) {
        calloutType = 'definition'
        title = 'KEY DEFINITION'
        bodyText = text.replace(/^\*\*(definition|key concept):\*\*\s*/i, '')
      } else if (lower.startsWith('**example:**') || lower.startsWith('**worked example:**')) {
        calloutType = 'example'
        title = 'WORKED EXAMPLE'
        bodyText = text.replace(/^\*\*(example|worked example):\*\*\s*/i, '')
      } else if (lower.startsWith('**takeaway:**') || lower.startsWith('**key takeaway:**')) {
        calloutType = 'takeaway'
        title = 'KEY TAKEAWAY'
        bodyText = text.replace(/^\*\*(takeaway|key takeaway):\*\*\s*/i, '')
      } else if (
        lower.startsWith('**warning:**') ||
        lower.startsWith('**pitfall:**') ||
        lower.startsWith('**common mistake:**')
      ) {
        calloutType = 'warning'
        title = 'COMMON MISTAKE / WATCH OUT'
        bodyText = text.replace(/^\*\*(warning|pitfall|common mistake):\*\*\s*/i, '')
      }

      if (calloutType !== 'default') {
        out.push(
          `<div class="nb-callout nb-callout-${calloutType}"><div class="nb-callout-header">${title}</div><div class="nb-callout-body">${parseInline(bodyText)}</div></div>`,
        )
      } else {
        out.push(`<blockquote class="nb-blockquote">${parseInline(text)}</blockquote>`)
      }
      continue
    }

    // Unordered List - or *
    const ulMatch = trimmed.match(/^[-*•]\s+(.*)$/)
    if (ulMatch) {
      if (!inList || listType !== 'ul') {
        closeList()
        inList = true
        listType = 'ul'
        out.push('<ul class="nb-ul">')
      }
      out.push(`<li>${parseInline(ulMatch[1])}</li>`)
      continue
    }

    // Ordered List 1.
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/)
    if (olMatch) {
      if (!inList || listType !== 'ol') {
        closeList()
        inList = true
        listType = 'ol'
        out.push('<ol class="nb-ol">')
      }
      out.push(`<li>${parseInline(olMatch[2])}</li>`)
      continue
    }

    // Blank line
    if (!trimmed) {
      closeList()
      continue
    }

    // Paragraph
    closeList()
    out.push(`<p class="nb-p">${parseInline(trimmed)}</p>`)
  }

  closeList()
  closeTable()

  return out.join('\n')
}

// ─────────────────────────────────────────────────────────────
// 1. POWERPOINT PRESENTATION SLIDES STYLES & GENERATOR
// ─────────────────────────────────────────────────────────────

/**
 * Returns stylesheet for PowerPoint-inspired landscape presentation slides (1123px × 794px).
 */
export function getSlideStyles(): string {
  return `
    @page {
      size: A4 landscape;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f2b48;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    /* ── 16:9 / A4 Landscape Presentation Slide ──────────────── */
    .nb-slide {
      width: 1123px;
      height: 794px;
      min-height: 794px;
      max-height: 794px;
      background: #ffffff;
      position: relative;
      box-sizing: border-box;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      padding: 34px 52px 26px 52px;
      page-break-after: always;
      break-after: page;
    }

    /* ── Cover Slide ────────────────────────────────────────── */
    .nb-cover-slide {
      background: linear-gradient(135deg, #071e3d 0%, #0c355b 45%, #0284c7 100%);
      color: #ffffff;
      justify-content: space-between;
      padding: 44px 56px 36px 56px;
    }

    .nb-cover-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .nb-cover-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .nb-cover-brand-icon {
      font-size: 22px;
    }

    .nb-cover-brand-text {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: #7dd3fc;
    }

    .nb-cover-badge {
      background: rgba(56, 189, 248, 0.2);
      border: 1px solid rgba(125, 211, 252, 0.4);
      color: #e0f2fe;
      font-size: 11px;
      font-weight: 700;
      padding: 4px 14px;
      border-radius: 20px;
      letter-spacing: 0.05em;
    }

    .nb-cover-body {
      margin: auto 0;
      padding: 10px 0;
    }

    .nb-cover-wave-svg {
      width: 100%;
      height: 40px;
      margin-bottom: 16px;
    }

    .nb-cover-title {
      font-size: 36px;
      font-weight: 900;
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: #ffffff;
      margin: 0 0 10px 0;
      text-shadow: 0 2px 10px rgba(0,0,0,0.3);
    }

    .nb-cover-subtitle {
      font-size: 17px;
      color: #bae6fd;
      line-height: 1.5;
      margin: 0 0 24px 0;
      font-weight: 400;
      max-width: 950px;
    }

    .nb-cover-meta-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(12px);
      border-radius: 12px;
      padding: 16px 22px;
    }

    .nb-cover-meta-col {
      display: flex;
      flex-direction: column;
    }

    .nb-cover-meta-label {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #7dd3fc;
      font-weight: 800;
      margin-bottom: 3px;
    }

    .nb-cover-meta-val {
      font-size: 13.5px;
      font-weight: 600;
      color: #ffffff;
    }

    .nb-cover-themes {
      margin-top: 18px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .nb-cover-themes-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #7dd3fc;
      margin-right: 4px;
    }

    .nb-cover-pill {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 10px;
      background: rgba(56, 189, 248, 0.2);
      border: 1px solid rgba(125, 211, 252, 0.35);
      color: #e0f2fe;
      border-radius: 6px;
    }

    .nb-cover-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid rgba(255, 255, 255, 0.15);
      padding-top: 12px;
      font-size: 10.5px;
      color: #94a3b8;
    }

    /* ── Agenda / TOC Slide ─────────────────────────────────── */
    .nb-agenda-header {
      font-size: 22px;
      font-weight: 800;
      color: #0a2540;
      border-bottom: 2.5px solid #0284c7;
      padding-bottom: 8px;
      margin-bottom: 20px;
    }

    .nb-agenda-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px;
      flex: 1;
    }

    .nb-agenda-card {
      background: #f8fcff;
      border: 1px solid #e0f2fe;
      border-left: 4.5px solid #0284c7;
      border-radius: 8px;
      padding: 14px 18px;
    }

    .nb-agenda-ch-title {
      font-size: 14.5px;
      font-weight: 700;
      color: #0a2540;
      margin-bottom: 8px;
    }

    .nb-agenda-sections {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12.5px;
      color: #334155;
    }

    /* ── Topic Presentation Slide Header & Title ────────────── */
    .nb-slide-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #e0f2fe;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }

    .nb-slide-tracker {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .nb-slide-app-tag {
      font-size: 10.5px;
      font-weight: 800;
      color: #0284c7;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .nb-slide-divider {
      color: #cbd5e1;
    }

    .nb-slide-topic-tag {
      font-size: 11px;
      font-weight: 700;
      color: #0369a1;
      background: #e0f2fe;
      padding: 2.5px 10px;
      border-radius: 12px;
    }

    .nb-slide-counter {
      font-size: 11px;
      font-weight: 800;
      color: #0284c7;
      background: #f0f9ff;
      border: 1px solid #bae6fd;
      padding: 3px 10px;
      border-radius: 6px;
      letter-spacing: 0.05em;
    }

    .nb-slide-title-block {
      margin-bottom: 14px;
    }

    .nb-slide-title {
      font-size: 22px;
      font-weight: 800;
      color: #0a2540;
      line-height: 1.25;
      margin: 0;
      letter-spacing: -0.01em;
    }

    /* ── 2-Column Presentation Grid ─────────────────────────── */
    .nb-slide-grid {
      display: grid;
      grid-template-columns: 1.15fr 1fr;
      gap: 20px;
      flex: 1;
      min-height: 0;
    }

    .nb-slide-grid-single {
      grid-template-columns: 1fr;
    }

    .nb-card {
      background: #f8fcff;
      border: 1px solid #e0f2fe;
      border-radius: 10px;
      padding: 16px 20px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .nb-card-title {
      font-size: 10px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0284c7;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .nb-card-body {
      font-size: 13.5px;
      line-height: 1.6;
      color: #1e293b;
      flex: 1;
    }

    .nb-card-body p {
      margin: 0 0 10px 0;
    }

    .nb-card-body p:last-child {
      margin-bottom: 0;
    }

    .nb-card-body ul, .nb-card-body ol {
      margin: 0 0 10px 0;
      padding-left: 20px;
    }

    .nb-card-body li {
      margin-bottom: 4px;
    }

    /* Presentation Math Cards */
    .nb-hero-math-card {
      background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
      border: 1.5px solid #bae6fd;
      border-left: 5px solid #0284c7;
      border-radius: 8px;
      padding: 12px 18px;
      margin-bottom: 12px;
      text-align: center;
    }

    .nb-hero-math-card .katex-display {
      font-size: 16px;
      margin: 2px 0 !important;
    }

    .nb-math-card {
      background: #f8fcff;
      border: 1px solid #e0f2fe;
      border-left: 3.5px solid #0284c7;
      border-radius: 6px;
      padding: 10px 14px;
      margin: 10px 0;
      text-align: center;
    }

    .nb-math-card .katex-display {
      font-size: 15px;
      margin: 2px 0 !important;
    }

    /* Presentation Active Learning Callouts */
    .nb-callout {
      border-radius: 8px;
      padding: 10px 14px;
      margin: 10px 0;
      border: 1px solid;
    }

    .nb-callout-header {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 4px;
    }

    .nb-callout-body {
      font-size: 12.5px;
      line-height: 1.55;
    }

    .nb-callout-definition {
      background: #f0f9ff;
      border-color: #bae6fd;
      border-left: 4px solid #0284c7;
    }
    .nb-callout-definition .nb-callout-header {
      color: #0284c7;
    }

    .nb-callout-example {
      background: #f5f8ff;
      border-color: #c7d2fe;
      border-left: 4px solid #4f46e5;
    }
    .nb-callout-example .nb-callout-header {
      color: #4f46e5;
    }

    .nb-callout-warning {
      background: #fff1f2;
      border-color: #fecdd3;
      border-left: 4px solid #e11d48;
    }
    .nb-callout-warning .nb-callout-header {
      color: #e11d48;
    }

    /* Presentation Tables */
    .nb-table-wrap {
      margin: 8px 0;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #bae6fd;
    }

    .nb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      background: #ffffff;
    }

    .nb-table th {
      background: #e0f2fe;
      color: #0a2540;
      font-weight: 700;
      padding: 7px 12px;
      text-align: left;
      border-bottom: 1.5px solid #bae6fd;
    }

    .nb-table td {
      padding: 6px 12px;
      border-bottom: 1px solid #f0f9ff;
      color: #334155;
    }

    .nb-table tr:last-child td {
      border-bottom: none;
    }

    /* Bottom Takeaway Banner */
    .nb-slide-takeaway {
      background: linear-gradient(90deg, #f0fdfa 0%, #ccfbf1 100%);
      border: 1.5px solid #99f6e4;
      border-left: 5px solid #0d9488;
      border-radius: 8px;
      padding: 10px 16px;
      margin-top: 12px;
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .nb-takeaway-badge {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #0d9488;
      background: #ffffff;
      padding: 3px 8px;
      border-radius: 4px;
      white-space: nowrap;
    }

    .nb-takeaway-text {
      font-size: 13px;
      font-weight: 600;
      color: #134e4a;
      line-height: 1.45;
    }

    .nb-slide-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #e0f2fe;
      padding-top: 8px;
      margin-top: 10px;
      font-size: 10px;
      color: #64748b;
    }
  `
}

/**
 * Builds the complete PowerPoint-inspired landscape slide deck HTML.
 */
export function generateSlideDeckHtml(nb: CompiledNotebook): string {
  const chapters = nb.chapters || []
  const slides: string[] = []

  const waveSvg = `
    <svg class="nb-cover-wave-svg" viewBox="0 0 500 60" preserveAspectRatio="none">
      <path d="M0,25 C150,55 350,-5 500,25 L500,60 L0,60 Z" fill="#e0f2fe" opacity="0.6"/>
      <path d="M0,35 C180,65 320,5 500,35 L500,60 L0,60 Z" fill="#bae6fd" opacity="0.5"/>
      <path d="M0,45 C200,60 300,20 500,45 L500,60 L0,60 Z" fill="#0284c7" opacity="0.25"/>
    </svg>
  `

  let dateFormatted = new Date().toLocaleDateString()
  if (nb.generated_at) {
    const d = new Date(nb.generated_at)
    if (!isNaN(d.getTime())) {
      dateFormatted = d.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    }
  }

  const themesPills =
    nb.key_themes && nb.key_themes.length
      ? `<div class="nb-cover-themes">
          <span class="nb-cover-themes-label">KEY FOCUS THEMES:</span>
          ${nb.key_themes.map((t) => `<span class="nb-cover-pill">${parseInlineMath(t)}</span>`).join('')}
         </div>`
      : ''

  // ── Slide 1: Cover Slide ──────────────────────────────────
  const coverSlide = `
    <div class="nb-slide nb-cover-slide">
      <div class="nb-cover-header">
        <div class="nb-cover-brand">
          <span class="nb-cover-brand-icon">🌊</span>
          <span class="nb-cover-brand-text">Deniz AI · Presentation Study Deck</span>
        </div>
        <span class="nb-cover-badge">SYNTHESIS SLIDES</span>
      </div>

      <div class="nb-cover-body">
        ${waveSvg}
        <h1 class="nb-cover-title">${nb.title || nb.document_title || 'Study Presentation'}</h1>
        <div class="nb-cover-subtitle">${nb.subtitle || 'Personalized Active Learning & Conceptual Slide Deck'}</div>

        <div class="nb-cover-meta-row">
          <div class="nb-cover-meta-col">
            <span class="nb-cover-meta-label">SOURCE BOOK</span>
            <span class="nb-cover-meta-val">${nb.document_title || 'Reference Material'}</span>
          </div>
          <div class="nb-cover-meta-col">
            <span class="nb-cover-meta-label">AUTHOR</span>
            <span class="nb-cover-meta-val">${nb.author || 'Academic Textbook'}</span>
          </div>
          <div class="nb-cover-meta-col">
            <span class="nb-cover-meta-label">SYNTHESIS SCOPE</span>
            <span class="nb-cover-meta-val">${nb.total_notes_compiled || 0} study notes · ${chapters.length} chapters</span>
          </div>
          <div class="nb-cover-meta-col">
            <span class="nb-cover-meta-label">COMPILED DATE</span>
            <span class="nb-cover-meta-val">${dateFormatted}</span>
          </div>
        </div>

        ${themesPills}
      </div>

      <div class="nb-cover-footer">
        <span>Deniz AI Learning Environment · Ocean Edition</span>
        <span>Designed for Deep Comprehension & High-Impact Revision</span>
      </div>
    </div>
  `
  slides.push(coverSlide)

  // ── Slide 2: Agenda Slide (if multi-chapter or > 3 sections)
  const totalSections = chapters.reduce((acc, c) => acc + (c.sections?.length || 0), 0)
  if (chapters.length >= 2 || totalSections >= 4) {
    let agendaCardsHtml = ''
    chapters.forEach((ch, chIdx) => {
      const sections = ch.sections || []
      agendaCardsHtml += `
        <div class="nb-agenda-card">
          <div class="nb-agenda-ch-title">0${chIdx + 1}. ${ch.title || 'Chapter'}</div>
          <ul class="nb-agenda-sections">
            ${sections
              .slice(0, 5)
              .map((s, sIdx) => `<li>▸ ${chIdx + 1}.${sIdx + 1} ${s.title || 'Section'}</li>`)
              .join('')}
            ${sections.length > 5 ? `<li>+ ${sections.length - 5} more sections…</li>` : ''}
          </ul>
        </div>
      `
    })

    const agendaSlide = `
      <div class="nb-slide">
        <div class="nb-slide-header">
          <div class="nb-slide-tracker">
            <span class="nb-slide-app-tag">🌊 DENIZ STUDY DECK</span>
            <span class="nb-slide-divider">/</span>
            <span class="nb-slide-topic-tag">EXECUTIVE AGENDA</span>
          </div>
          <span class="nb-slide-counter">SLIDE __SLIDE__ / __TOTAL__</span>
        </div>
        <div class="nb-agenda-header">STUDY & REVISION ROADMAP</div>
        <div class="nb-agenda-grid">
          ${agendaCardsHtml}
        </div>
        <div class="nb-slide-footer">
          <span>${nb.document_title || 'Reference Material'}</span>
          <span>Deniz AI Active Study Deck</span>
        </div>
      </div>
    `
    slides.push(agendaSlide)
  }

  // ── Topic Presentation Slides ─────────────────────────────
  chapters.forEach((ch, chIdx) => {
    const sections = ch.sections || []

    sections.forEach((sec, sIdx) => {
      // Parse markdown content into structured HTML elements
      const parsedFullHtml = markdownToNotebookHtml(sec.content)

      // Separate display math, tables, code blocks, or active learning callouts into the Right Card
      const mathCards: string[] = []
      const tables: string[] = []
      const codeBlocks: string[] = []
      const callouts: string[] = []
      const proseLines: string[] = []

      // Extract specific HTML components
      const tempDivLines = parsedFullHtml.split('\n')
      tempDivLines.forEach((l) => {
        const line = l.trim()
        if (!line) return
        if (line.includes('class="nb-math-card"')) {
          mathCards.push(line.replace('class="nb-math-card"', 'class="nb-hero-math-card"'))
        } else if (line.includes('class="nb-table-wrap"')) {
          tables.push(line)
        } else if (line.includes('class="nb-code-block"')) {
          codeBlocks.push(line)
        } else if (line.includes('class="nb-callout"')) {
          callouts.push(line)
        } else {
          proseLines.push(line)
        }
      })

      const hasRightContent = mathCards.length > 0 || tables.length > 0 || codeBlocks.length > 0 || callouts.length > 0
      const leftColHtml = proseLines.join('\n') || `<p class="nb-p">${sec.title}</p>`

      let rightColHtml = ''
      if (hasRightContent) {
        rightColHtml = `
          <div class="nb-card">
            <div class="nb-card-title">📐 MATHEMATICAL FORMULATION & EVIDENCE</div>
            <div class="nb-card-body">
              ${mathCards.join('\n')}
              ${tables.join('\n')}
              ${codeBlocks.join('\n')}
              ${callouts.join('\n')}
            </div>
          </div>
        `
      }

      const gridCls = hasRightContent ? 'nb-slide-grid' : 'nb-slide-grid nb-slide-grid-single'

      const takeawayHtml = sec.takeaway?.trim()
        ? `<div class="nb-slide-takeaway">
            <span class="nb-takeaway-badge">⚡ KEY TAKEAWAY</span>
            <span class="nb-takeaway-text">${parseInlineMath(sec.takeaway)}</span>
           </div>`
        : ''

      const sourceCitation =
        sec.source_pages && sec.source_pages.length
          ? `${nb.document_title || 'Reference Material'} · Source: p. ${sec.source_pages.join(', ')}`
          : nb.document_title || 'Reference Material'

      const topicSlide = `
        <div class="nb-slide">
          <div class="nb-slide-header">
            <div class="nb-slide-tracker">
              <span class="nb-slide-app-tag">🌊 DENIZ STUDY DECK</span>
              <span class="nb-slide-divider">/</span>
              <span class="nb-slide-topic-tag">CHAPTER ${chIdx + 1} · ${ch.title || 'Chapter'}</span>
            </div>
            <span class="nb-slide-counter">SLIDE __SLIDE__ / __TOTAL__</span>
          </div>

          <div class="nb-slide-title-block">
            <h2 class="nb-slide-title">${chIdx + 1}.${sIdx + 1} ${sec.title || 'Core Topic'}</h2>
          </div>

          <div class="${gridCls}">
            <div class="nb-card">
              <div class="nb-card-title">📌 CORE ARCHITECTURAL PRINCIPLES & CONCEPTS</div>
              <div class="nb-card-body">
                ${leftColHtml}
              </div>
            </div>
            ${rightColHtml}
          </div>

          ${takeawayHtml}

          <div class="nb-slide-footer">
            <span>${sourceCitation}</span>
            <span>Deniz AI Active Study Deck</span>
          </div>
        </div>
      `
      slides.push(topicSlide)
    })
  })

  // Stamp exact slide numbers: "SLIDE 02 / 08"
  const totalSlides = slides.length
  return slides
    .map((slideHtml, idx) => {
      const slideNum = idx + 1
      const padNum = slideNum < 10 ? `0${slideNum}` : String(slideNum)
      const padTotal = totalSlides < 10 ? `0${totalSlides}` : String(totalSlides)
      return slideHtml
        .replace(/__SLIDE__/g, padNum)
        .replace(/__TOTAL__/g, padTotal)
    })
    .join('\n')
}

// ─────────────────────────────────────────────────────────────
// 2. CLASSIC A4 PORTRAIT DOCUMENT STYLES & GENERATOR
// ─────────────────────────────────────────────────────────────

/**
 * Returns notebook CSS stylesheet with Ocean ("Deniz") visual styling for A4 portrait documents.
 */
export function getNotebookStyles(): string {
  return `
    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 13px;
      line-height: 1.6;
      color: #0f2b48;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    .nb-page {
      width: 794px;
      height: 1123px;
      min-height: 1123px;
      max-height: 1123px;
      padding: 40px 48px 46px 48px;
      margin: 0 auto;
      background: #ffffff;
      position: relative;
      box-sizing: border-box;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }

    .nb-cover-page {
      background: linear-gradient(175deg, #f0f9ff 0%, #e0f2fe 35%, #ffffff 75%);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .nb-cover-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #bae6fd;
      padding-bottom: 12px;
    }

    .nb-cover-brand {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #0284c7;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .nb-cover-tag {
      font-size: 9px;
      font-weight: 700;
      color: #0369a1;
      background: #e0f2fe;
      border: 1px solid #7dd3fc;
      padding: 2px 8px;
      border-radius: 12px;
    }

    .nb-cover-main {
      padding: 20px 0;
    }

    .nb-ocean-wave-svg {
      width: 100%;
      height: 48px;
      margin-bottom: 18px;
    }

    .nb-cover-title {
      font-size: 29px;
      font-weight: 800;
      color: #0a2540;
      line-height: 1.18;
      margin: 0 0 10px 0;
      letter-spacing: -0.02em;
    }

    .nb-cover-subtitle {
      font-size: 14.5px;
      color: #475569;
      margin: 0 0 20px 0;
      line-height: 1.5;
    }

    .nb-cover-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px;
      margin: 22px 0;
      background: rgba(255, 255, 255, 0.85);
      border: 1px solid #bae6fd;
      border-radius: 12px;
      padding: 16px 20px;
      backdrop-filter: blur(4px);
    }

    .nb-meta-item {
      display: flex;
      flex-direction: column;
    }

    .nb-meta-label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #0284c7;
      font-weight: 800;
    }

    .nb-meta-val {
      font-size: 13px;
      font-weight: 600;
      color: #0f2b48;
      margin-top: 2px;
    }

    .nb-themes-label {
      font-size: 9.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #0077b6;
      margin-bottom: 8px;
    }

    .nb-themes-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .nb-theme-pill {
      font-size: 11px;
      font-weight: 600;
      padding: 4px 10px;
      background: #e0f2fe;
      color: #0369a1;
      border-radius: 6px;
      border: 1px solid #bae6fd;
    }

    .nb-cover-footer {
      border-top: 1px solid #bae6fd;
      padding-top: 12px;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #64748b;
    }

    .nb-toc-header {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: #0a2540;
      border-bottom: 2.5px solid #0284c7;
      padding-bottom: 8px;
      margin-bottom: 20px;
    }

    .nb-toc-chapter {
      background: #f8fcff;
      border: 1px solid #e0f2fe;
      border-left: 4px solid #0284c7;
      border-radius: 8px;
      padding: 14px 18px;
      margin-bottom: 14px;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-toc-chapter-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
      border-bottom: 1px solid #e0f2fe;
      padding-bottom: 6px;
    }

    .nb-toc-ch-num {
      font-size: 11px;
      font-weight: 800;
      color: #0284c7;
      background: #e0f2fe;
      padding: 2px 7px;
      border-radius: 4px;
    }

    .nb-toc-ch-title {
      font-size: 14px;
      font-weight: 700;
      color: #0a2540;
    }

    .nb-toc-sections {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
    }

    .nb-toc-sections li {
      display: flex;
      align-items: baseline;
      font-size: 12px;
      color: #334155;
    }

    .nb-toc-sec-num {
      font-weight: 700;
      color: #0284c7;
      width: 32px;
      flex-shrink: 0;
    }

    .nb-toc-sec-title {
      flex: 1;
    }

    .nb-toc-page {
      font-size: 10.5px;
      color: #94a3b8;
      font-weight: 600;
      margin-left: 8px;
    }

    .nb-chapter-banner {
      background: linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%);
      border: 1px solid #bae6fd;
      border-left: 4.5px solid #0284c7;
      border-radius: 8px;
      padding: 14px 18px;
      margin-bottom: 20px;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-chapter-badge {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #0284c7;
      margin-bottom: 4px;
    }

    .nb-chapter-title {
      font-size: 17px;
      font-weight: 800;
      color: #0a2540;
      margin: 0 0 4px 0;
      line-height: 1.25;
    }

    .nb-chapter-summary {
      font-size: 12px;
      color: #475569;
      margin: 0;
      font-style: italic;
      line-height: 1.45;
    }

    .nb-section {
      margin-bottom: 22px;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-section-header {
      display: flex;
      align-items: baseline;
      gap: 10px;
      border-bottom: 1.5px solid #e0f2fe;
      padding-bottom: 6px;
      margin-bottom: 11px;
      page-break-after: avoid;
      break-after: avoid;
    }

    .nb-section-num {
      font-size: 13px;
      font-weight: 800;
      color: #0284c7;
    }

    .nb-section-title {
      font-size: 14.5px;
      font-weight: 700;
      color: #0a2540;
      margin: 0;
      flex: 1;
    }

    .nb-source-ref {
      font-size: 10px;
      color: #0369a1;
      font-weight: 600;
      background: #e0f2fe;
      padding: 2px 7px;
      border-radius: 4px;
    }

    .nb-section-content {
      font-size: 12.5px;
      line-height: 1.6;
    }

    .nb-p {
      margin: 0 0 10px 0;
      color: #1e293b;
      line-height: 1.6;
    }

    .nb-h1, .nb-h2, .nb-h3, .nb-h4 {
      color: #0a2540;
      margin: 12px 0 6px 0;
      font-weight: 700;
      page-break-after: avoid;
      break-after: avoid;
    }

    .nb-h1 { font-size: 15.5px; }
    .nb-h2 { font-size: 14px; }
    .nb-h3 { font-size: 13px; }
    .nb-h4 { font-size: 12px; }

    .nb-ul, .nb-ol {
      margin: 0 0 10px 0;
      padding-left: 20px;
      color: #1e293b;
    }

    .nb-ul li, .nb-ol li {
      margin-bottom: 4px;
    }

    .nb-inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11px;
      background: #f0f9ff;
      color: #0369a1;
      padding: 1.5px 5px;
      border-radius: 4px;
      border: 1px solid #bae6fd;
    }

    .nb-math-card {
      background: #f8fcff;
      border: 1px solid #e0f2fe;
      border-left: 3.5px solid #0284c7;
      border-radius: 6px;
      padding: 10px 16px;
      margin: 11px 0;
      display: flex;
      justify-content: center;
      align-items: center;
      overflow-x: auto;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-math-card .katex-display {
      margin: 0 !important;
    }

    .nb-callout {
      border-radius: 8px;
      padding: 10px 14px;
      margin: 11px 0;
      page-break-inside: avoid;
      break-inside: avoid;
      border: 1px solid;
    }

    .nb-callout-header {
      font-size: 9px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 4px;
    }

    .nb-callout-body {
      font-size: 12px;
      line-height: 1.55;
    }

    .nb-callout-definition {
      background: #f0f9ff;
      border-color: #bae6fd;
      border-left: 3.5px solid #0284c7;
    }
    .nb-callout-definition .nb-callout-header {
      color: #0284c7;
    }

    .nb-callout-example {
      background: #f5f8ff;
      border-color: #c7d2fe;
      border-left: 3.5px solid #4f46e5;
    }
    .nb-callout-example .nb-callout-header {
      color: #4f46e5;
    }

    .nb-callout-takeaway {
      background: #f0fdfa;
      border-color: #99f6e4;
      border-left: 3.5px solid #0d9488;
    }
    .nb-callout-takeaway .nb-callout-header {
      color: #0d9488;
    }

    .nb-callout-warning {
      background: #fff1f2;
      border-color: #fecdd3;
      border-left: 3.5px solid #e11d48;
    }
    .nb-callout-warning .nb-callout-header {
      color: #e11d48;
    }

    .nb-blockquote {
      margin: 10px 0;
      padding: 7px 14px;
      border-left: 3px solid #7dd3fc;
      background: #f0f9ff;
      color: #334155;
      font-style: italic;
      font-size: 12px;
      border-radius: 0 6px 6px 0;
    }

    .nb-table-wrap {
      margin: 11px 0;
      overflow-x: auto;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11.5px;
      background: #ffffff;
      border: 1px solid #bae6fd;
      border-radius: 6px;
    }

    .nb-table th {
      background: #e0f2fe;
      color: #0a2540;
      font-weight: 700;
      text-align: left;
      padding: 7px 10px;
      border-bottom: 1.5px solid #7dd3fc;
    }

    .nb-table td {
      padding: 6px 10px;
      border-bottom: 1px solid #f0f9ff;
      color: #334155;
    }

    .nb-table tr:nth-child(even) {
      background: #f8fcff;
    }

    .nb-code-block {
      background: #0f2b48;
      color: #f0f9ff;
      border-radius: 6px;
      margin: 11px 0;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
      font-size: 11px;
    }

    .nb-code-header {
      background: #0a2540;
      color: #7dd3fc;
      padding: 4px 10px;
      font-size: 8.5px;
      font-weight: 700;
      letter-spacing: 0.06em;
      border-bottom: 1px solid #1e3a5f;
    }

    .nb-code-block pre {
      margin: 0;
      padding: 10px;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      line-height: 1.45;
    }

    .nb-page-header {
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      color: #0284c7;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      border-bottom: 1px solid #e0f2fe;
      padding-bottom: 4px;
      margin-bottom: 14px;
    }

    .nb-page-footer {
      position: absolute;
      bottom: 20px;
      left: 48px;
      right: 48px;
      display: flex;
      justify-content: space-between;
      font-size: 8.5px;
      color: #64748b;
      border-top: 1px solid #e0f2fe;
      padding-top: 5px;
    }
  `
}

function estimateSectionWeight(sec: CompiledSection): number {
  const textLen = (sec.content || '').length
  const mathMatches = (sec.content || '').match(/(\$\$|\\\[|\n```)/g)?.length || 0
  const lines = (sec.content || '').split('\n').length
  let weight = 80 + Math.ceil(textLen / 2.2) + lines * 8 + mathMatches * 85
  if (sec.takeaway) weight += 80
  return weight
}

/**
 * Builds the complete A4 portrait document pages HTML structure of the notebook.
 */
export function generateNotebookBodyHtml(nb: CompiledNotebook): string {
  const chapters = nb.chapters || []
  const pages: string[] = []

  const waveSvg = `
    <svg class="nb-ocean-wave-svg" viewBox="0 0 500 60" preserveAspectRatio="none">
      <path d="M0,25 C150,55 350,-5 500,25 L500,60 L0,60 Z" fill="#e0f2fe" opacity="0.6"/>
      <path d="M0,35 C180,65 320,5 500,35 L500,60 L0,60 Z" fill="#bae6fd" opacity="0.5"/>
      <path d="M0,45 C200,60 300,20 500,45 L500,60 L0,60 Z" fill="#0284c7" opacity="0.2"/>
    </svg>
  `

  let dateFormatted = new Date().toLocaleDateString()
  if (nb.generated_at) {
    const d = new Date(nb.generated_at)
    if (!isNaN(d.getTime())) {
      dateFormatted = d.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    }
  }

  const themesHtml =
    nb.key_themes && nb.key_themes.length
      ? `<div class="nb-cover-themes">
          <div class="nb-themes-label">KEY FOCUS THEMES</div>
          <div class="nb-themes-list">
            ${nb.key_themes.map((t) => `<span class="nb-theme-pill">${parseInlineMath(t)}</span>`).join('')}
          </div>
         </div>`
      : ''

  // Page 1: Cover
  const coverHtml = `
    <div class="nb-page nb-cover-page">
      <div class="nb-cover-top">
        <div class="nb-cover-brand">
          <span>🌊 DENIZ AI</span>
          <span style="color:#94a3b8;margin:0 4px;">·</span>
          <span>STUDY COMPANION</span>
        </div>
        <span class="nb-cover-tag">SYNTHESIS NOTEBOOK</span>
      </div>

      <div class="nb-cover-main">
        ${waveSvg}
        <h1 class="nb-cover-title">${nb.title || nb.document_title || 'Study Notebook'}</h1>
        <div class="nb-cover-subtitle">${nb.subtitle || 'Personalized Study, Synthesis & Revision Guide'}</div>

        <div class="nb-cover-meta-grid">
          <div class="nb-meta-item">
            <span class="nb-meta-label">SOURCE BOOK</span>
            <span class="nb-meta-val">${nb.document_title || 'Reference Material'}</span>
          </div>
          <div class="nb-meta-item">
            <span class="nb-meta-label">AUTHOR</span>
            <span class="nb-meta-val">${nb.author || 'Academic Textbook'}</span>
          </div>
          <div class="nb-meta-item">
            <span class="nb-meta-label">SYNTHESIS SCOPE</span>
            <span class="nb-meta-val">${nb.total_notes_compiled || 0} study notes across ${chapters.length} chapters</span>
          </div>
          <div class="nb-meta-item">
            <span class="nb-meta-label">COMPILED DATE</span>
            <span class="nb-meta-val">${dateFormatted}</span>
          </div>
        </div>

        ${themesHtml}
      </div>

      <div class="nb-cover-footer">
        <span>Deniz AI Learning Environment · Ocean Edition</span>
        <span>Designed for Deep Comprehension & Long-Term Revision</span>
      </div>
    </div>
  `
  pages.push(coverHtml)

  // Page 2: Table of Contents (if multi-chapter or > 3 sections)
  const totalSections = chapters.reduce((acc, c) => acc + (c.sections?.length || 0), 0)
  if (chapters.length >= 2 || totalSections >= 4) {
    let tocListHtml = ''
    chapters.forEach((ch, chIdx) => {
      const sections = ch.sections || []
      tocListHtml += `
        <div class="nb-toc-chapter">
          <div class="nb-toc-chapter-header">
            <span class="nb-toc-ch-num">0${chIdx + 1}</span>
            <span class="nb-toc-ch-title">${ch.title || 'Untitled Chapter'}</span>
          </div>
          <ul class="nb-toc-sections">
            ${sections
              .map(
                (s, sIdx) => `
              <li>
                <span class="nb-toc-sec-num">${chIdx + 1}.${sIdx + 1}</span>
                <span class="nb-toc-sec-title">${s.title || 'Section'}</span>
                ${s.source_pages?.length ? `<span class="nb-toc-page">p. ${s.source_pages[0]}</span>` : ''}
              </li>
            `,
              )
              .join('')}
          </ul>
        </div>
      `
    })

    const tocPageHtml = `
      <div class="nb-page nb-toc-page">
        <div class="nb-page-header">
          <span>🌊 DENIZ · ${nb.document_title || 'STUDY NOTEBOOK'}</span>
          <span>TABLE OF CONTENTS</span>
        </div>
        <div class="nb-toc-header">TABLE OF CONTENTS</div>
        <div class="nb-toc-grid">
          ${tocListHtml}
        </div>
        <div class="nb-page-footer">
          <span>Deniz AI Study Companion · ${nb.title || 'Notebook'}</span>
          <span>Page __PAGE__ of __TOTAL__</span>
        </div>
      </div>
    `
    pages.push(tocPageHtml)
  }

  // Content Pages
  const PAGE_BUDGET = 940

  chapters.forEach((ch, chIdx) => {
    const sections = ch.sections || []
    let currentBannerRendered = false
    let currentSectionsHtml = ''
    let currentPageWeight = 0

    const flushPage = () => {
      if (!currentSectionsHtml) return

      const bannerHtml = currentBannerRendered
        ? ''
        : `
          <div class="nb-chapter-banner">
            <div class="nb-chapter-badge">CHAPTER ${chIdx + 1}</div>
            <h2 class="nb-chapter-title">${ch.title || 'Untitled Chapter'}</h2>
            ${ch.summary ? `<p class="nb-chapter-summary">${ch.summary}</p>` : ''}
          </div>
        `

      const contentPage = `
        <div class="nb-page nb-content-page">
          <div class="nb-page-header">
            <span>🌊 DENIZ · ${nb.document_title || 'STUDY NOTEBOOK'}</span>
            <span>CHAPTER ${chIdx + 1}${currentBannerRendered ? ' (CONT.)' : ''}</span>
          </div>
          ${bannerHtml}
          <div class="nb-chapter-body">
            ${currentSectionsHtml}
          </div>
          <div class="nb-page-footer">
            <span>Deniz AI Study Companion · ${nb.title || 'Notebook'}</span>
            <span>Page __PAGE__ of __TOTAL__</span>
          </div>
        </div>
      `
      pages.push(contentPage)
      currentSectionsHtml = ''
      currentPageWeight = 0
      currentBannerRendered = true
    }

    sections.forEach((sec, sIdx) => {
      const pageBadge =
        sec.source_pages && sec.source_pages.length
          ? `<span class="nb-source-ref">p. ${sec.source_pages.join(', ')}</span>`
          : ''

      const contentHtml = markdownToNotebookHtml(sec.content)

      const takeawayHtml = sec.takeaway?.trim()
        ? `<div class="nb-callout nb-callout-takeaway">
            <div class="nb-callout-header">KEY TAKEAWAY</div>
            <div class="nb-callout-body">${parseInlineMath(sec.takeaway)}</div>
           </div>`
        : ''

      const sectionHtml = `
        <article class="nb-section">
          <header class="nb-section-header">
            <div class="nb-section-num">${chIdx + 1}.${sIdx + 1}</div>
            <h3 class="nb-section-title">${sec.title || 'Untitled Section'}</h3>
            ${pageBadge}
          </header>
          <div class="nb-section-content">
            ${contentHtml}
            ${takeawayHtml}
          </div>
        </article>
      `

      const weight = estimateSectionWeight(sec)
      const bannerWeight = currentBannerRendered ? 0 : 100

      if (currentPageWeight + bannerWeight + weight > PAGE_BUDGET && currentSectionsHtml.length > 0) {
        flushPage()
      }

      currentSectionsHtml += sectionHtml
      currentPageWeight += weight
    })

    flushPage()
  })

  const totalPages = pages.length
  return pages
    .map((pageHtml, idx) => {
      const pageNum = idx + 1
      return pageHtml
        .replace(/__PAGE__/g, String(pageNum))
        .replace(/__TOTAL__/g, String(totalPages))
    })
    .join('\n')
}

/**
 * Saves binary PDF bytes via Tauri native Save File dialog or browser download fallback.
 */
export async function savePdfBytes(bytes: Uint8Array, defaultFilename: string): Promise<boolean> {
  const cleanFilename = (defaultFilename.endsWith('.pdf') ? defaultFilename : `${defaultFilename}.pdf`).replace(
    /[<>:"/\\|?*]/g,
    '-',
  )

  try {
    const platform = await detectPlatform()
    if (platform === 'tauri') {
      const dialog = await import('@tauri-apps/plugin-dialog')
      const fs = await import('@tauri-apps/plugin-fs')

      const savePath = await dialog.save({
        title: 'Save Study Notebook PDF',
        defaultPath: cleanFilename,
        filters: [{ name: 'PDF Document', extensions: ['pdf'] }],
      })

      if (!savePath) {
        return false // User cancelled
      }

      await fs.writeFile(savePath, bytes)
      return true
    }
  } catch (err) {
    console.warn('Native Tauri PDF save failed, attempting browser download fallback:', err)
  }

  // Browser download fallback
  try {
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = cleanFilename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 20_000)
    return true
  } catch (err) {
    console.error('Browser PDF download failed:', err)
    throw err
  }
}

/**
 * Generates and downloads/saves a publication-grade PDF using jsPDF and high-resolution canvas capture.
 * Supports:
 * - 'slides' (Default): PowerPoint landscape 16:9 presentation deck (1123px × 794px).
 * - 'document': A4 portrait reading companion (794px × 1123px).
 */
export async function exportCompiledNotebookPdf(
  nb: CompiledNotebook,
  options?: ExportPdfOptions,
): Promise<boolean> {
  const isSlides = (options?.layout ?? 'slides') === 'slides'
  const pageWidthPx = isSlides ? 1123 : 794
  const pageHeightPx = isSlides ? 794 : 1123
  const pdfOrientation = isSlides ? 'landscape' : 'portrait'
  const pdfPageW = isSlides ? 297 : 210
  const pdfPageH = isSlides ? 210 : 297

  const container = document.createElement('div')
  container.id = 'nb-pdf-render-host'
  container.style.position = 'fixed'
  container.style.left = '0'
  container.style.top = '0'
  container.style.width = `${pageWidthPx}px`
  container.style.background = '#ffffff'
  container.style.color = '#0f2b48'
  container.style.zIndex = '-99999'
  container.style.opacity = '0.01'
  container.style.pointerEvents = 'none'

  const styles = isSlides ? getSlideStyles() : getNotebookStyles()
  const bodyHtml = isSlides ? generateSlideDeckHtml(nb) : generateNotebookBodyHtml(nb)

  const styleEl = document.createElement('style')
  styleEl.innerHTML = `${katexCss}\n${styles}`
  container.appendChild(styleEl)

  const contentWrap = document.createElement('div')
  contentWrap.className = isSlides ? 'nb-slides-container' : 'nb-pages-container'
  contentWrap.style.width = `${pageWidthPx}px`
  contentWrap.innerHTML = bodyHtml
  container.appendChild(contentWrap)

  document.body.appendChild(container)

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready
    }
    await new Promise((r) => setTimeout(r, 250))

    const { jsPDF } = await import('jspdf')
    const html2canvas = (await import('html2canvas')).default

    const pageSelector = isSlides ? '.nb-slide' : '.nb-page'
    const pageEls = container.querySelectorAll<HTMLElement>(pageSelector)
    if (pageEls.length === 0) {
      throw new Error('No presentation pages or slides were generated to export.')
    }

    const doc = new jsPDF({
      orientation: pdfOrientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    })

    // Render each slide/page into an exact A4 page
    for (let i = 0; i < pageEls.length; i++) {
      const pageEl = pageEls[i]
      const canvas = await html2canvas(pageEl, {
        scale: 2.0, // Crisp 192 DPI print quality
        useCORS: true,
        backgroundColor: '#ffffff',
        width: pageWidthPx,
        height: pageHeightPx,
        windowWidth: pageWidthPx,
        windowHeight: pageHeightPx,
        logging: false,
      })

      const imgData = canvas.toDataURL('image/jpeg', 0.95)
      if (i > 0) {
        doc.addPage('a4', pdfOrientation)
      }
      doc.addImage(imgData, 'JPEG', 0, 0, pdfPageW, pdfPageH, undefined, 'FAST')
    }

    const arrayBuffer = doc.output('arraybuffer')
    const bytes = new Uint8Array(arrayBuffer)
    const docTitle = nb.title || nb.document_title || 'Study Presentation'
    const suffix = isSlides ? 'slides' : 'notebook'
    const filename = `${safeFilename(docTitle)}-${suffix}.pdf`

    return await savePdfBytes(bytes, filename)
  } finally {
    container.remove()
  }
}

/**
 * Opens a dedicated vector print view for native Chromium/WebView2 Vector PDF export.
 */
export function printCompiledNotebook(nb: CompiledNotebook, options?: ExportPdfOptions): void {
  const isSlides = (options?.layout ?? 'slides') === 'slides'
  const styles = isSlides ? getSlideStyles() : getNotebookStyles()
  const bodyHtml = isSlides ? generateSlideDeckHtml(nb) : generateNotebookBodyHtml(nb)

  const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${nb.title || nb.document_title || 'Study Presentation'} — Deniz AI</title>
  <style>
    ${katexCss}
    ${styles}
  </style>
</head>
<body>
  ${bodyHtml}
</body>
</html>`

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.style.visibility = 'hidden'
  document.body.appendChild(iframe)

  const doc = iframe.contentWindow?.document
  if (doc) {
    doc.open()
    doc.write(fullHtml)
    doc.close()

    setTimeout(() => {
      iframe.contentWindow?.focus()
      iframe.contentWindow?.print()
      setTimeout(() => iframe.remove(), 60000)
    }, 600)
  }
}

/**
 * Legacy learning analytics PDF exporter.
 */
export async function exportNotebookPdf(nb: NotebookPdfData): Promise<boolean> {
  const syntheticCompiled: CompiledNotebook = {
    title: `${nb.docTitle} — Learning Analytics & Review`,
    subtitle: 'Study Session History, Prioritized Concepts & Performance Summary',
    document_id: 'doc-legacy',
    document_title: nb.docTitle,
    author: nb.author,
    generated_at: new Date().toISOString(),
    total_notes_compiled: (nb.weak || []).length + (nb.strong || []).length,
    key_themes: (nb.weak || []).slice(0, 5).map((w) => w.name),
    chapters: [
      {
        title: 'Prioritized Review & Learning Map',
        summary: `Study Time: ${formatDuration(nb.totals.time_s)}, Questions: ${nb.totals.questions}, Pages Visited: ${nb.totals.pages_visited}`,
        sections: [
          {
            title: 'Knowledge Map & Sections Explored',
            content: (nb.sections || [])
              .map((s) => `- ${s.title}${s.start_page ? ` (p. ${s.start_page})` : ''}`)
              .join('\n'),
          },
          {
            title: 'Concepts to Prioritize',
            content: (nb.weak || [])
              .map(
                (w) =>
                  `> **Definition:** **${w.name}** (${Math.round((w.confidence || 0) * 100)}% confidence)\n>${w.definition ? ` ${w.definition}` : ''}`,
              )
              .join('\n\n'),
          },
        ],
      },
      ...(nb.mistakes && nb.mistakes.length > 0
        ? [
            {
              title: 'Review of Common Mistakes',
              summary: 'Past quiz questions and missed answers for retention reinforcement.',
              sections: [
                {
                  title: 'Past Quiz Errors & Corrections',
                  content: nb.mistakes
                    .map(
                      (m) =>
                        `> **Warning:** **${m.question}**\n> Correct Answer: ${m.correct ? `$${m.correct}$` : 'N/A'}`,
                    )
                    .join('\n\n'),
                },
              ],
            },
          ]
        : []),
    ],
  }

  return exportCompiledNotebookPdf(syntheticCompiled, { layout: 'document' })
}

function safeFilename(s: string): string {
  return s.replace(/[^a-z0-9-]+/gi, '-').replace(/-+/g, '-').slice(0, 60) || 'notebook'
}