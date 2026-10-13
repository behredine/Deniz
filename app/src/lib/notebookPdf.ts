export function getBrandLogoSvg(size = 80, className = ''): string {
  return `<svg class="${className}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="${size}" height="${size}" style="display:inline-block;flex-shrink:0;vertical-align:middle;">
  <defs>
    <linearGradient id="nb-bf-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4ADE80" />
      <stop offset="100%" stop-color="#16A34A" />
    </linearGradient>
    <linearGradient id="nb-bb-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#A7F3D0" />
      <stop offset="100%" stop-color="#4ADE80" />
    </linearGradient>
    <linearGradient id="nb-cb-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#4B5563" />
      <stop offset="100%" stop-color="#1F2933" />
    </linearGradient>
    <linearGradient id="nb-ld-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#D1FAE5" />
      <stop offset="100%" stop-color="#4ADE80" />
    </linearGradient>
    <linearGradient id="nb-cw-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#15803D" />
      <stop offset="100%" stop-color="#14532D" />
    </linearGradient>
    <linearGradient id="nb-gf-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65" />
      <stop offset="85%" stop-color="#FFFFFF" stop-opacity="0.0" />
    </linearGradient>
    <linearGradient id="nb-gc-grad" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.32" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.0" />
    </linearGradient>
  </defs>
  <g transform="translate(6.63, 75.59) scale(0.9851)">
    <g fill="url(#nb-cb-grad)" stroke="#1F2933" stroke-width="66" stroke-linejoin="round" stroke-linecap="round">
      <rect x="520" y="42" width="76" height="130" rx="36" />
      <rect x="730" y="42" width="76" height="130" rx="36" />
      <rect x="850" y="196" width="134" height="74" rx="36" />
      <rect x="850" y="336" width="134" height="74" rx="36" />
      <rect x="850" y="476" width="134" height="74" rx="36" />
      <rect x="850" y="616" width="134" height="74" rx="36" />
      <rect x="520" y="714" width="76" height="130" rx="36" />
      <rect x="730" y="714" width="76" height="130" rx="36" />
    </g>
    <rect x="380" y="136" width="510" height="614" rx="84" fill="url(#nb-cb-grad)" stroke="#1F2933" stroke-width="66" stroke-linejoin="round" />
    <path d="M 440 160 L 830 160" stroke="#6B7280" stroke-width="7" stroke-linecap="round" opacity="0.85" />
    <rect x="404" y="152" width="462" height="160" rx="60" fill="url(#nb-gc-grad)" pointer-events="none" />
    <path fill="url(#nb-ld-grad)" stroke="#1F2933" stroke-width="14" stroke-linejoin="round" fill-rule="evenodd" d="M 560 256 L 680 256 C 788 256, 846 328, 846 443 C 846 558, 788 630, 680 630 L 560 630 Z M 636 338 L 636 548 L 676 548 C 736 548, 772 506, 772 443 C 772 380, 736 338, 676 338 Z" />
    <rect x="42" y="270" width="340" height="530" rx="64" fill="url(#nb-bb-grad)" stroke="#1F2933" stroke-width="66" stroke-linejoin="round" />
    <path d="M 96 294 L 320 294" stroke="#FFFFFF" stroke-width="6" stroke-linecap="round" opacity="0.6" />
    <path fill="url(#nb-cw-grad)" stroke="#1F2933" stroke-width="66" stroke-linejoin="round" stroke-linecap="round" d="M 310 820 C 372 840, 448 830, 502 780 C 482 710, 444 670, 396 662 C 374 718, 342 776, 310 820 Z" />
    <path fill="url(#nb-bf-grad)" stroke="#1F2933" stroke-width="66" stroke-linejoin="round" stroke-linecap="round" d="M 126 150 C 126 94, 172 54, 230 54 L 410 54 C 468 54, 510 94, 510 150 L 510 670 C 510 710, 532 760, 560 804 C 564 812, 560 822, 550 828 C 518 842, 440 852, 350 820 C 246 784, 126 730, 126 650 Z" />
    <path fill="url(#nb-gf-grad)" pointer-events="none" d="M 148 146 C 148 106, 180 76, 226 76 L 410 76 C 456 76, 488 106, 488 146 L 488 320 C 416 360, 240 360, 148 310 Z" />
  </g>
</svg>`
}

export const BRAND_MARK_SVG = getBrandLogoSvg(22)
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

import { escapeHtml, normalizeMath, renderMathHtml, segmentBareLatex, segmentMath } from './mathTex'
import katexCss from 'katex/dist/katex.min.css?raw'
import type { CompiledNotebook } from '../types'
import { formatDuration, detectPlatform } from './platform'
import { renderDiagramSvg } from './diagramRenderer'
import { trackNotebookExported } from './telemetry'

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
  const html = renderMathHtml(math, display)
  return html || `<code class="katex-fallback">${escapeHtml(display ? `$$${math}$$` : `$${math}$`)}</code>`
}

/**
 * Preprocesses markdown text to extract full mathematical equations into display math blocks ($$...$$)
 * and format inline parameters ($...$) so that KaTeX renders them with complete mathematical precision.
 */
export function preprocessProseMath(text?: string): string {
  if (!text) return ''
  let s = text.replace(/\r\n/g, '\n')

  const normalizeEq = (raw: string): string => {
    let eq = raw.trim().replace(/[.,;]+$/, '')
    eq = eq.replace(/\bhead_([0-9a-zA-Z]+)/g, '\\text{head}_$1')
    eq = normalizeMath(eq, false)
    return eq
  }

  const processLineForEquations = (line: string): string => {
    const colonIdx = line.indexOf(':')
    if (colonIdx === -1) return line

    const before = line.slice(0, colonIdx + 1)
    const after = line.slice(colonIdx + 1).trim()

    // 1. Equation with equals sign: e.g. Attention(...) = ... or FFN(x) = ...
    const eqMatch = after.match(
      /^([A-Za-z]+(?:\([A-Za-z0-9,\s_+\-*^/\\{}()]+\))?\s*=\s*.+?)(?=(\s+(?:The|This|These|Where|where|Each|By|When|For|To|Furthermore|Hence|Thus|Therefore)\b|\.\s+[A-Z]|\.$|$))/,
    )
    if (
      eqMatch &&
      (eqMatch[1].includes('\\') || eqMatch[1].includes('^') || eqMatch[1].includes('_') || eqMatch[1].includes('='))
    ) {
      const eq = normalizeEq(eqMatch[1])
      const rest = after.slice(eqMatch[0].length).trim()
      return `${before}\n\n$$\n${eq}\n$$\n\n${processLineForEquations(rest)}`
    }

    // 2. Named function call: e.g. LayerNorm(x + Sublayer(x))
    const fnMatch = after.match(
      /^((?:LayerNorm|Sublayer|Softmax|Attention|FFN)\([A-Za-z0-9,\s_+\-*^/\\{}()]+\))([.\s]+.*|$)/i,
    )
    if (fnMatch) {
      const eq = normalizeEq(fnMatch[1])
      const rest = fnMatch[2].replace(/^[.,;\s]+/, '')
      return `${before} $${eq}$ ${processLineForEquations(rest)}`
    }

    return line
  }

  // 1. Extract equations following colons or starting after a sentence
  const lines = s.split('\n')
  const processedLines = lines.map((line) => {
    const trimmed = line.trim()
    if (trimmed.startsWith('```') || trimmed.startsWith('$$') || trimmed.startsWith('>')) {
      return line
    }
    // A line that already carries delimited math is left alone: rewriting it
    // used to reach inside $...$ and split \sum_{i=1} into stray fragments.
    if (/\$\$?[^$]+\$\$?/.test(trimmed) || trimmed.includes('\\(') || trimmed.includes('\\[')) {
      return line
    }
    return processLineForEquations(line)
  })

  s = processedLines.join('\n')

  // 2. Promote bare math in prose to delimited math. Runs per text segment so
  //    already-delimited math is never rewritten from the inside, which used to
  //    turn `\sqrt{x_1^2}` into `\sqrt{x_$1^2$}` and corrupt the exponent.
  s = segmentMath(s)
    .map((seg) => {
      if (seg.type === 'math') {
        return seg.display ? '$$' + seg.value + '$$' : '$' + seg.value.trim() + '$'
      }
      let chunk = seg.value
      chunk = chunk.replace(/(?<![\w\\])\bd_\{?model\}?/g, 'd_{\\text{model}}')
      chunk = chunk.replace(
        /(?<![\w$\\])\b(\d+\/(?:\\sqrt\{[^{}]+\}|sqrt\([A-Za-z0-9_]+\)))(?![\w$])/g,
        (_m, g: string) => {
          const inner = g.includes('\\sqrt') ? g : g.replace(/sqrt\(([^)]+)\)/, '\\sqrt{$1}')
          const [num, den] = inner.split('/')
          return `$\\frac{${num}}{${den}}$`
        },
      )
      chunk = chunk.replace(
        /(?<![\w$\\])((?:softmax|Softmax|LayerNorm|Sublayer|FFN)\([A-Za-z0-9_,\s^\\{}()]*\))(?!\w)/g,
        (_m, g: string) => `$${normalizeEq(g)}$`,
      )
      return chunk
    })
    .join('')

  return s
}

/**
 * Parses inline math ($...$, \(...\)) and unwrapped LaTeX expressions in prose.
 */
export function parseInlineMath(text?: string): string {
  if (!text) return ''

  // If text is already converted to KaTeX HTML, avoid re-processing
  if (text.includes('class="katex"')) return text

  // HTML tags and already-rendered KaTeX are lifted out first so the shared
  // segmenter only ever sees prose. That keeps markup intact and stops the
  // math engine from double-rendering.
  const spans: string[] = []
  const shield = (html: string) => {
    spans.push(html)
    return `@@DENIZ_SAFE_${spans.length - 1}@@`
  }

  const guarded = text
    .replace(/<span class="katex[\s\S]*?<\/span>/g, shield)
    .replace(/<[^>]+>/g, shield)

  const rendered = segmentBareLatex(guarded)
    .map((seg) => (seg.type === 'math' ? renderMathToHtml(seg.value, seg.display) : seg.value))
    .join('')

  return rendered.replace(/@@DENIZ_SAFE_(\d+)@@/g, (_m, idx: string) => spans[Number(idx)] ?? '')
}

export interface NotebookBlock {
  type: 'heading' | 'paragraph' | 'math' | 'code' | 'table' | 'callout' | 'list'
  html: string
  estimatedHeight: number
}

/**
 * Parses markdown into atomic semantic blocks with height estimation for layout intelligence.
 */
export function parseNotebookMarkdownBlocks(markdown?: string, contextTitle?: string): NotebookBlock[] {
  if (!markdown) return []

  const preprocessed = preprocessProseMath(markdown)
  const lines = preprocessed.replace(/\r\n/g, '\n').split('\n')
  const blocks: NotebookBlock[] = []

  let inCode = false
  let codeLang = ''
  let codeBuffer: string[] = []

  let inMath = false
  let mathBuffer: string[] = []

  let inList = false
  let listType: 'ul' | 'ol' = 'ul'
  let listItems: string[] = []

  let inTable = false
  let tableHeader: string[] = []
  let tableRows: string[][] = []

  const parseInline = (text: string): string => {
    let s = text
    s = s.replace(/`([^`]+)`/g, '<code class="nb-inline-code">$1</code>')
    s = parseInlineMath(s)
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    s = s.replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '<em>$1</em>')
    return s
  }

  const closeList = () => {
    if (inList) {
      const tag = listType === 'ul' ? 'ul' : 'ol'
      const itemsHtml = listItems.map((li) => `<li>${parseInline(li)}</li>`).join('')
      const html = `<${tag} class="nb-${tag}">${itemsHtml}</${tag}>`
      blocks.push({
        type: 'list',
        html,
        estimatedHeight: 14 + listItems.length * 20,
      })
      inList = false
      listItems = []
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
      blocks.push({
        type: 'table',
        html,
        estimatedHeight: 36 + tableRows.length * 28,
      })
      inTable = false
      tableHeader = []
      tableRows = []
    }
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
        const langLower = (codeLang || '').toLowerCase().trim()
        if (langLower === 'mermaid' || langLower === 'diagram' || langLower === 'flowchart') {
          const rawCode = codeBuffer.join('\n')
          const svg = renderDiagramSvg(rawCode)
          const diagTitle = contextTitle ? `DIAGRAM · ${contextTitle.toUpperCase()}` : 'CONCEPTUAL FLOW & ARCHITECTURE'
          blocks.push({
            type: 'callout',
            html: `<div class="nb-diagram-card"><div class="nb-diagram-card-title">${escapeHtml(diagTitle)}</div><div class="nb-diagram-svg-container">${svg}</div></div>`,
            estimatedHeight: 220,
          })
        } else {
          const escaped = codeBuffer.join('\n').replace(/</g, '&lt;').replace(/>/g, '&gt;')
          blocks.push({
            type: 'code',
            html: `<div class="nb-code-block"><div class="nb-code-header"><span class="nb-code-lang">${escapeHtml(codeLang || 'CODE')}</span><span class="nb-code-dots"><i></i><i></i><i></i></span></div><pre><code>${escaped}</code></pre></div>`,
            estimatedHeight: 52 + codeBuffer.length * 18,
          })
        }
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
        blocks.push({
          type: 'math',
          html: `<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`,
          estimatedHeight: math.includes('\\\\') || math.includes('aligned') ? 120 : 75,
        })
        continue
      }
      if (!inMath) {
        inMath = true
        mathBuffer = [trimmed.slice(startLen)]
      } else {
        inMath = false
        mathBuffer.push(trimmed.slice(0, -endMarker.length))
        const math = mathBuffer.join('\n').trim()
        blocks.push({
          type: 'math',
          html: `<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`,
          estimatedHeight: math.includes('\\\\') || math.includes('aligned') ? 120 : 75,
        })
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
        blocks.push({
          type: 'math',
          html: `<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`,
          estimatedHeight: math.includes('\\\\') || math.includes('aligned') ? 120 : 75,
        })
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
        blocks.push({
          type: 'heading',
          html: `<h${level} class="${cls}">${parseInline(text)}</h${level}>`,
          estimatedHeight: level === 1 ? 46 : level === 2 ? 38 : 32,
        })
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

      if (lower.startsWith('**definition:**') || lower.startsWith('**key concept:**') || lower.startsWith('**concept:**')) {
        calloutType = 'definition'
        title = '🎯 KEY DEFINITION'
        bodyText = text.replace(/^\*\*(definition|key concept|concept):\*\*\s*/i, '')
      } else if (lower.startsWith('**theorem:**') || lower.startsWith('**principle:**') || lower.startsWith('**law:**') || lower.startsWith('**rule:**')) {
        calloutType = 'theorem'
        title = '📐 CORE THEOREM & PRINCIPLE'
        bodyText = text.replace(/^\*\*(theorem|principle|law|rule):\*\*\s*/i, '')
      } else if (lower.startsWith('**worked example:**') || lower.startsWith('**example:**') || lower.startsWith('**derivation:**') || lower.startsWith('**walkthrough:**')) {
        calloutType = 'example'
        title = '🧪 WORKED DEMONSTRATION & EXAMPLE'
        bodyText = text.replace(/^\*\*(worked example|example|derivation|walkthrough):\*\*\s*/i, '')
      } else if (lower.startsWith('**intuition:**') || lower.startsWith('**mental model:**') || lower.startsWith('**analogy:**') || lower.startsWith('**insight:**')) {
        calloutType = 'intuition'
        title = '💡 CONCEPTUAL INTUITION & MENTAL MODEL'
        bodyText = text.replace(/^\*\*(intuition|mental model|analogy|insight):\*\*\s*/i, '')
      } else if (
        lower.startsWith('**warning:**') ||
        lower.startsWith('**pitfall:**') ||
        lower.startsWith('**common mistake:**') ||
        lower.startsWith('**misconception:**') ||
        lower.startsWith('**caution:**')
      ) {
        calloutType = 'warning'
        title = '⚠️ COMMON MISCONCEPTION / WATCH OUT'
        bodyText = text.replace(/^\*\*(warning|pitfall|common mistake|misconception|caution):\*\*\s*/i, '')
      } else if (
        lower.startsWith('**self-assessment:**') ||
        lower.startsWith('**review question:**') ||
        lower.startsWith('**review questions:**') ||
        lower.startsWith('**exercise:**') ||
        lower.startsWith('**practice:**') ||
        lower.startsWith('**check:**')
      ) {
        calloutType = 'quiz'
        title = '❓ SELF-ASSESSMENT & ACTIVE RECALL'
        bodyText = text.replace(/^\*\*(self-assessment|review questions?|exercise|practice|check):\*\*\s*/i, '')
      } else if (lower.startsWith('**takeaway:**') || lower.startsWith('**key takeaway:**')) {
        calloutType = 'takeaway'
        title = '⚡ HIGH-YIELD TAKEAWAY'
        bodyText = text.replace(/^\*\*(takeaway|key takeaway):\*\*\s*/i, '')
      }

      if (calloutType !== 'default') {
        blocks.push({
          type: 'callout',
          html: `<div class="nb-callout nb-callout-${calloutType}"><div class="nb-callout-header">${title}</div><div class="nb-callout-body">${parseInline(bodyText)}</div></div>`,
          estimatedHeight: 52 + Math.ceil(bodyText.length / 75) * 19,
        })
      } else {
        blocks.push({
          type: 'callout',
          html: `<blockquote class="nb-blockquote">${parseInline(text)}</blockquote>`,
          estimatedHeight: 40 + Math.ceil(text.length / 75) * 19,
        })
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
        listItems = []
      }
      listItems.push(ulMatch[1])
      continue
    }

    // Ordered List 1.
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/)
    if (olMatch) {
      if (!inList || listType !== 'ol') {
        closeList()
        inList = true
        listType = 'ol'
        listItems = []
      }
      listItems.push(olMatch[2])
      continue
    }

    // Blank line
    if (!trimmed) {
      closeList()
      continue
    }

    // Paragraph
    closeList()
    blocks.push({
      type: 'paragraph',
      html: `<p class="nb-p">${parseInline(trimmed)}</p>`,
      estimatedHeight: Math.max(30, Math.ceil(trimmed.length / 75) * 19 + 10),
    })
  }

  closeList()
  closeTable()

  return blocks
}

/**
 * Parses markdown into structured HTML with KaTeX math and active learning components.
 */
export function markdownToNotebookHtml(markdown?: string): string {
  if (!markdown) return ''
  return parseNotebookMarkdownBlocks(markdown).map((b) => b.html).join('\n')
}

export interface ParsedSlideBlocks {
  extractedDiagram: string | null
  proseHtml: string
  mathCards: string[]
  tables: string[]
  codeBlocks: string[]
  callouts: string[]
}

/**
 * Parses markdown specifically for 2-column landscape slides.
 * Extracts embedded vector diagrams (Mermaid), math equations, tables, code blocks,
 * and callouts as complete, closed atomic HTML blocks so tags never leak or break columns.
 */
export function parseSlideMarkdown(markdown?: string): ParsedSlideBlocks {
  if (!markdown) {
    return {
      extractedDiagram: null,
      proseHtml: '',
      mathCards: [],
      tables: [],
      codeBlocks: [],
      callouts: [],
    }
  }

  let extractedDiagram: string | null = null

  // 1. Extract any ```mermaid, ```diagram, ```flowchart blocks and strip them cleanly from prose
  const preprocessed = preprocessProseMath(markdown)
  const cleanedMarkdown = preprocessed.replace(
    /```(?:mermaid|flowchart|diagram)\s*\n([\s\S]*?)```/gi,
    (_, code) => {
      if (!extractedDiagram) {
        extractedDiagram = code.trim()
      }
      return ''
    },
  )

  const lines = cleanedMarkdown.replace(/\r\n/g, '\n').split('\n')
  const proseOut: string[] = []
  const mathCards: string[] = []
  const tables: string[] = []
  const codeBlocks: string[] = []
  const callouts: string[] = []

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
      proseOut.push(listType === 'ul' ? '</ul>' : '</ol>')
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
      tables.push(html)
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
        codeBlocks.push(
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
        mathCards.push(`<div class="nb-hero-math-card">${renderMathToHtml(math, true)}</div>`)
        continue
      }
      if (!inMath) {
        inMath = true
        mathBuffer = [trimmed.slice(startLen)]
      } else {
        inMath = false
        mathBuffer.push(trimmed.slice(0, -endMarker.length))
        const math = mathBuffer.join('\n').trim()
        mathCards.push(`<div class="nb-hero-math-card">${renderMathToHtml(math, true)}</div>`)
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
        mathCards.push(`<div class="nb-hero-math-card">${renderMathToHtml(math, true)}</div>`)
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
        proseOut.push(`<h${level} class="${cls}">${parseInline(text)}</h${level}>`)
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

      if (lower.startsWith('**definition:**') || lower.startsWith('**key concept:**') || lower.startsWith('**concept:**')) {
        calloutType = 'definition'
        title = '🎯 KEY DEFINITION'
        bodyText = text.replace(/^\*\*(definition|key concept|concept):\*\*\s*/i, '')
      } else if (lower.startsWith('**theorem:**') || lower.startsWith('**principle:**') || lower.startsWith('**law:**') || lower.startsWith('**rule:**')) {
        calloutType = 'theorem'
        title = '📐 CORE THEOREM & PRINCIPLE'
        bodyText = text.replace(/^\*\*(theorem|principle|law|rule):\*\*\s*/i, '')
      } else if (lower.startsWith('**worked example:**') || lower.startsWith('**example:**') || lower.startsWith('**derivation:**') || lower.startsWith('**walkthrough:**')) {
        calloutType = 'example'
        title = '🧪 WORKED DEMONSTRATION & EXAMPLE'
        bodyText = text.replace(/^\*\*(worked example|example|derivation|walkthrough):\*\*\s*/i, '')
      } else if (lower.startsWith('**intuition:**') || lower.startsWith('**mental model:**') || lower.startsWith('**analogy:**') || lower.startsWith('**insight:**')) {
        calloutType = 'intuition'
        title = '💡 CONCEPTUAL INTUITION & MENTAL MODEL'
        bodyText = text.replace(/^\*\*(intuition|mental model|analogy|insight):\*\*\s*/i, '')
      } else if (
        lower.startsWith('**warning:**') ||
        lower.startsWith('**pitfall:**') ||
        lower.startsWith('**common mistake:**') ||
        lower.startsWith('**misconception:**') ||
        lower.startsWith('**caution:**')
      ) {
        calloutType = 'warning'
        title = '⚠️ COMMON MISCONCEPTION / WATCH OUT'
        bodyText = text.replace(/^\*\*(warning|pitfall|common mistake|misconception|caution):\*\*\s*/i, '')
      } else if (
        lower.startsWith('**self-assessment:**') ||
        lower.startsWith('**review question:**') ||
        lower.startsWith('**review questions:**') ||
        lower.startsWith('**exercise:**') ||
        lower.startsWith('**practice:**') ||
        lower.startsWith('**check:**')
      ) {
        calloutType = 'quiz'
        title = '❓ SELF-ASSESSMENT & ACTIVE RECALL'
        bodyText = text.replace(/^\*\*(self-assessment|review questions?|exercise|practice|check):\*\*\s*/i, '')
      } else if (lower.startsWith('**takeaway:**') || lower.startsWith('**key takeaway:**')) {
        calloutType = 'takeaway'
        title = '⚡ HIGH-YIELD TAKEAWAY'
        bodyText = text.replace(/^\*\*(takeaway|key takeaway):\*\*\s*/i, '')
      }

      if (calloutType !== 'default') {
        callouts.push(
          `<div class="nb-callout nb-callout-${calloutType}"><div class="nb-callout-header">${title}</div><div class="nb-callout-body">${parseInline(bodyText)}</div></div>`,
        )
      } else {
        proseOut.push(`<blockquote class="nb-blockquote">${parseInline(text)}</blockquote>`)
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
        proseOut.push('<ul class="nb-ul">')
      }
      proseOut.push(`<li>${parseInline(ulMatch[1])}</li>`)
      continue
    }

    // Ordered List 1.
    const olMatch = trimmed.match(/^(\d+)[.)]\s+(.*)$/)
    if (olMatch) {
      if (!inList || listType !== 'ol') {
        closeList()
        inList = true
        listType = 'ol'
        proseOut.push('<ol class="nb-ol">')
      }
      proseOut.push(`<li>${parseInline(olMatch[2])}</li>`)
      continue
    }

    // Blank line
    if (!trimmed) {
      closeList()
      continue
    }

    // Paragraph
    closeList()
    proseOut.push(`<p class="nb-p">${parseInline(trimmed)}</p>`)
  }

  closeList()
  closeTable()

  return {
    extractedDiagram,
    proseHtml: proseOut.join('\n'),
    mathCards,
    tables,
    codeBlocks,
    callouts,
  }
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
      min-height: 794px;
      background: #ffffff;
      position: relative;
      box-sizing: border-box;
      overflow: visible;
      display: flex;
      flex-direction: column;
      padding: 24px 38px 18px 38px;
      page-break-after: always;
      break-after: page;
      word-break: break-word;
      overflow-wrap: break-word;
    }

    /* ── Cover Slide ────────────────────────────────────────── */
    .nb-cover-slide {
      background:
        radial-gradient(ellipse at 88% 12%, rgba(134, 239, 172, 0.35) 0%, rgba(34, 197, 94, 0.2) 32%, transparent 62%),
        radial-gradient(ellipse at 10% 86%, rgba(6, 78, 59, 0.75) 0%, transparent 58%),
        radial-gradient(circle at 45% 40%, rgba(74, 222, 128, 0.18) 0%, transparent 60%),
        linear-gradient(142deg, #064e3b 0%, #065f46 16%, #047857 38%, #10b981 68%, #22c55e 88%, #4ade80 100%);
      color: #ffffff;
      justify-content: space-between;
      padding: 38px 56px 32px 56px;
      position: relative;
    }

    .nb-cover-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid rgba(255, 255, 255, 0.28);
      padding-bottom: 12px;
    }

    .nb-cover-brand {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .nb-cover-brand-text {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: #ffffff;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.25);
    }

    .nb-cover-brand-sep {
      color: rgba(255, 255, 255, 0.5);
      margin: 0 2px;
    }

    .nb-cover-brand-sub {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #D1FAE5;
      text-transform: uppercase;
    }

    .nb-cover-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 4px 16px;
      line-height: 1.2;
      background: rgba(6, 78, 59, 0.65);
      border: 1px solid rgba(255, 255, 255, 0.45);
      color: #ffffff;
      font-size: 11px;
      font-weight: 700;
      border-radius: 9999px;
      letter-spacing: 0.06em;
      text-align: center;
      box-sizing: border-box;
      backdrop-filter: blur(8px);
    }

    .nb-cover-body {
      margin: auto 0;
      padding: 12px 0;
    }

    .nb-cover-hero-grid {
      display: flex;
      align-items: center;
      gap: 28px;
      margin-bottom: 12px;
    }

    .nb-cover-crest-container {
      position: relative;
      flex-shrink: 0;
    }

    .nb-cover-crest-glow {
      position: absolute;
      inset: -14px;
      background: radial-gradient(circle, rgba(74, 222, 128, 0.5) 0%, rgba(34, 197, 94, 0.2) 50%, transparent 70%);
      filter: blur(14px);
      z-index: 0;
      pointer-events: none;
    }

    .nb-cover-crest-card {
      position: relative;
      z-index: 1;
      width: 104px;
      height: 104px;
      background: rgba(255, 255, 255, 0.18);
      border: 1.5px solid rgba(255, 255, 255, 0.5);
      border-radius: 24px;
      backdrop-filter: blur(16px);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 16px 36px rgba(6, 78, 59, 0.45), 0 0 20px rgba(134, 239, 172, 0.35), inset 0 1px 1px rgba(255, 255, 255, 0.6);
    }

    .nb-cover-hero-info {
      flex: 1;
      min-width: 0;
    }

    .nb-cover-kicker {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #D1FAE5;
      margin-bottom: 6px;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
    }

    .nb-cover-title {
      font-size: 34px;
      font-weight: 900;
      line-height: 1.15;
      letter-spacing: -0.02em;
      color: #ffffff;
      margin: 0 0 8px 0;
      text-shadow: 0 2px 12px rgba(10, 45, 25, 0.4);
    }

    .nb-cover-subtitle {
      font-size: 16px;
      color: #F0FDF4;
      line-height: 1.5;
      margin: 0;
      font-weight: 500;
      max-width: 950px;
      text-shadow: 0 1px 4px rgba(0, 30, 15, 0.3);
    }

    .nb-cover-ribbon {
      width: 100%;
      height: 3px;
      background: linear-gradient(90deg, #FFFFFF 0%, #D1FAE5 40%, #86EFAC 75%, rgba(255, 255, 255, 0.15) 100%);
      border-radius: 2px;
      margin: 16px 0 20px 0;
      box-shadow: 0 0 12px rgba(134, 239, 172, 0.4);
    }

    .nb-cover-meta-row {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 16px;
      background: rgba(6, 78, 59, 0.65);
      border: 1.5px solid rgba(255, 255, 255, 0.35);
      backdrop-filter: blur(14px);
      border-radius: 14px;
      padding: 16px 22px;
      box-shadow: 0 10px 32px rgba(4, 47, 46, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.2);
      box-sizing: border-box;
    }

    .nb-cover-meta-col {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
    }

    .nb-cover-meta-label {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #86EFAC;
      font-weight: 800;
      margin-bottom: 4px;
      line-height: 1.2;
    }

    .nb-cover-meta-val {
      font-size: 13px;
      font-weight: 700;
      color: #ffffff;
      line-height: 1.35;
      word-break: break-word;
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
      color: #ffffff;
      margin-right: 4px;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
    }

    .nb-cover-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 4px 14px;
      line-height: 1.2;
      font-size: 11px;
      font-weight: 600;
      background: rgba(6, 78, 59, 0.65);
      color: #ffffff;
      border-radius: 9999px;
      border: 1px solid rgba(134, 239, 172, 0.45);
      box-shadow: 0 2px 6px rgba(4, 47, 46, 0.2);
      text-align: center;
      box-sizing: border-box;
      backdrop-filter: blur(8px);
    }

    .nb-cover-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid rgba(255, 255, 255, 0.25);
      padding-top: 12px;
      font-size: 10.5px;
      color: #F0FDF4;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
    }

    /* ── Agenda / TOC Slide ─────────────────────────────────── */
    .nb-agenda-header {
      font-size: 22px;
      font-weight: 800;
      color: #0a2540;
      border-bottom: 2.5px solid #16A34A;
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
      border: 1px solid #DCFCE7;
      border-left: 4.5px solid #16A34A;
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
      border-bottom: 1.5px solid #DCFCE7;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }

    .nb-slide-tracker {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .nb-slide-app-tag {
      font-size: 10px;
      font-weight: 800;
      color: #16A34A;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .nb-slide-divider {
      color: #cbd5e1;
    }

    .nb-slide-topic-tag {
      font-size: 10.5px;
      font-weight: 700;
      color: #15803D;
      background: #DCFCE7;
      padding: 2px 9px;
      border-radius: 10px;
    }

    .nb-slide-counter {
      font-size: 10.5px;
      font-weight: 800;
      color: #16A34A;
      background: #F0FDF4;
      border: 1px solid #BBF7D0;
      padding: 2.5px 8px;
      border-radius: 5px;
      letter-spacing: 0.05em;
    }

    .nb-slide-title-block {
      margin-bottom: 8px;
    }

    .nb-slide-title {
      font-size: 19px;
      font-weight: 800;
      color: #0a2540;
      line-height: 1.22;
      margin: 0;
      letter-spacing: -0.01em;
    }

    /* ── 2-Column Presentation Flex Grid (100% html2canvas & Print Fidelity) ── */
    .nb-slide-grid {
      display: flex;
      flex-direction: row;
      gap: 16px;
      flex: 1;
      min-height: 0;
      width: 100%;
      align-items: stretch;
      margin-bottom: 8px;
    }

    .nb-slide-grid-single {
      flex-direction: column;
    }

    .nb-slide-col {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    .nb-slide-col-left {
      flex: 1.1;
      min-width: 0;
    }

    .nb-slide-col-right {
      flex: 1;
      min-width: 0;
    }

    .nb-slide-grid-single .nb-slide-col-left {
      flex: 1;
    }

    .nb-card {
      background: #f8fcff;
      border: 1px solid #DCFCE7;
      border-radius: 9px;
      padding: 12px 15px;
      display: flex;
      flex-direction: column;
      flex: 1;
      min-height: 0;
      overflow: visible;
      box-sizing: border-box;
      word-break: break-word;
      overflow-wrap: break-word;
    }

    .nb-diagram-card {
      background: #f8fcff;
      border: 1px solid #BBF7D0;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .nb-diagram-card-title {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #16A34A;
      margin-bottom: 4px;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .nb-diagram-svg-container {
      width: 100%;
      flex: 1;
      min-height: 140px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      margin: auto 0;
    }

    .nb-diagram-svg-container svg {
      max-width: 100%;
      max-height: 100%;
      height: auto;
      display: block;
      margin: auto;
    }

    .nb-card-title {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #16A34A;
      margin-bottom: 6px;
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }

    .nb-card-body {
      font-size: 11.5px;
      line-height: 1.48;
      color: #1e293b;
      flex: 1;
      min-height: 0;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    .nb-card-body .nb-h1,
    .nb-card-body .nb-h2,
    .nb-card-body .nb-h3,
    .nb-card-body .nb-h4 {
      font-size: 13px;
      font-weight: 700;
      color: #0F172A;
      margin: 8px 0 4px 0;
      line-height: 1.3;
    }

    .nb-card-body .nb-h1:first-child,
    .nb-card-body .nb-h2:first-child,
    .nb-card-body .nb-h3:first-child,
    .nb-card-body .nb-h4:first-child {
      margin-top: 0;
    }

    .nb-card-body p {
      margin: 0 0 7px 0;
    }

    .nb-card-body p:last-child {
      margin-bottom: 0;
    }

    .nb-card-body ul, .nb-card-body ol {
      margin: 0 0 7px 0;
      padding-left: 18px;
    }

    .nb-card-body li {
      margin-bottom: 3px;
    }

    /* Presentation Math Cards */
    .nb-hero-math-card {
      background: linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%);
      border: 1.5px solid #BBF7D0;
      border-left: 5px solid #16A34A;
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
      border: 1px solid #DCFCE7;
      border-left: 3.5px solid #16A34A;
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
      border-radius: 6px;
      padding: 6px 10px;
      margin: 5px 0;
      border: 1px solid;
      box-sizing: border-box;
    }

    .nb-callout-header {
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 2px;
    }

    .nb-callout-body {
      font-size: 11px;
      line-height: 1.42;
    }

    .nb-callout-definition {
      background: #F0FDF4;
      border-color: #BBF7D0;
      border-left: 4px solid #16A34A;
    }
    .nb-callout-definition .nb-callout-header {
      color: #16A34A;
    }

    .nb-callout-theorem {
      background: #f5f3ff;
      border-color: #ddd6fe;
      border-left: 3.5px solid #6366f1;
    }
    .nb-callout-theorem .nb-callout-header {
      color: #4f46e5;
    }

    .nb-callout-example {
      background: #f5f8ff;
      border-color: #c7d2fe;
      border-left: 3.5px solid #2563eb;
    }
    .nb-callout-example .nb-callout-header {
      color: #2563eb;
    }

    .nb-callout-intuition {
      background: #FDFBF7;
      border-color: #FDE68A;
      border-left: 3.5px solid #D97706;
    }
    .nb-callout-intuition .nb-callout-header {
      color: #B45309;
    }
    .nb-callout-intuition .nb-callout-body {
      color: #451A03;
    }

    .nb-callout-warning {
      background: #FEF2F2;
      border-color: #FECACA;
      border-left: 3.5px solid #EF4444;
    }
    .nb-callout-warning .nb-callout-header {
      color: #DC2626;
    }
    .nb-callout-warning .nb-callout-body {
      color: #7F1D1D;
    }

    .nb-callout-quiz {
      background: #F8FAFC;
      border-color: #E2E8F0;
      border-left: 3.5px solid #64748B;
    }
    .nb-callout-quiz .nb-callout-header {
      color: #334155;
    }
    .nb-callout-quiz .nb-callout-body {
      color: #1E293B;
    }

    .nb-callout-takeaway {
      background: #F8FAFC;
      border-color: #CBD5E1;
      border-left: 4px solid #0F172A;
    }
    .nb-callout-takeaway .nb-callout-header {
      color: #0F172A;
      font-weight: 900;
    }
    .nb-callout-takeaway .nb-callout-body {
      color: #0F172A;
      font-weight: 600;
    }

    .nb-inline-code, code:not(pre code) {
      font-family: "JetBrains Mono", Consolas, "SF Mono", Menlo, monospace;
      font-size: 0.88em;
      line-height: 1.2;
      vertical-align: baseline;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1px 4px;
      border-radius: 3px;
      border: 1px solid #e2e8f0;
    }

    /* Presentation Tables */
    .nb-table-wrap {
      margin: 6px 0;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #BBF7D0;
    }

    .nb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11px;
      background: #ffffff;
    }

    .nb-table th {
      background: #DCFCE7;
      color: #0a2540;
      font-weight: 700;
      padding: 5px 9px;
      text-align: left;
      border-bottom: 1.5px solid #BBF7D0;
    }

    .nb-table td {
      padding: 4px 9px;
      border-bottom: 1px solid #F0FDF4;
      color: #334155;
    }

    .nb-table tr:last-child td {
      border-bottom: none;
    }

    /* Learning Objectives in Slide */
    .nb-slide-objectives {
      display: flex;
      align-items: center;
      gap: 7px;
      background: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-left: 3px solid #16a34a;
      border-radius: 5px;
      padding: 4px 8px;
      margin-bottom: 7px;
    }

    .nb-obj-badge {
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #15803d;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .nb-obj-text {
      font-size: 10.5px;
      color: #166534;
      line-height: 1.3;
    }

    /* Bottom Takeaway Banner */
    .nb-slide-takeaway {
      background: linear-gradient(90deg, #f0fdfa 0%, #ccfbf1 100%);
      border: 1.5px solid #99f6e4;
      border-left: 4.5px solid #0d9488;
      border-radius: 7px;
      padding: 6px 12px;
      margin-top: 6px;
      display: flex;
      align-items: center;
      gap: 10px;
      box-sizing: border-box;
      flex-shrink: 0;
    }

    .nb-takeaway-badge {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.09em;
      color: #0d9488;
      background: #ffffff;
      padding: 2px 7px;
      border-radius: 4px;
      white-space: nowrap;
    }

    .nb-takeaway-text {
      font-size: 11px;
      font-weight: 600;
      color: #134e4a;
      line-height: 1.35;
    }

    .nb-slide-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #DCFCE7;
      padding-top: 5px;
      margin-top: 6px;
      font-size: 9.5px;
      color: #64748b;
      flex-shrink: 0;
    }
  `
}

/**
 * Builds the complete PowerPoint-inspired landscape slide deck HTML.
 */
export function generateSlideDeckHtml(nb: CompiledNotebook): string {
  const chapters = nb.chapters || []
  const slides: string[] = []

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
          ${getBrandLogoSvg(28)}
          <span class="nb-cover-brand-text">Deniz AI</span>
          <span class="nb-cover-brand-sep">·</span>
          <span class="nb-cover-brand-sub">Presentation Study Suite</span>
        </div>
        <span class="nb-cover-badge">SYNTHESIS SLIDES</span>
      </div>

      <div class="nb-cover-body">
        <div class="nb-cover-hero-grid">
          <div class="nb-cover-crest-container">
            <div class="nb-cover-crest-glow"></div>
            <div class="nb-cover-crest-card">
              ${getBrandLogoSvg(86)}
            </div>
          </div>
          <div class="nb-cover-hero-info">
            <div class="nb-cover-kicker">ACTIVE KNOWLEDGE SYNTHESIS</div>
            <h1 class="nb-cover-title">${nb.title || nb.document_title || 'Study Presentation'}</h1>
            <div class="nb-cover-subtitle">${nb.subtitle || 'Personalized Active Learning & Conceptual Slide Deck'}</div>
          </div>
        </div>

        <div class="nb-cover-ribbon"></div>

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
        <span>Deniz · Knowledge + Technology Edition</span>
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
            <span class="nb-slide-app-tag">${BRAND_MARK_SVG} <span style="margin-left:4px;">DENIZ STUDY DECK</span></span>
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
      // Cleanly parse markdown into structured components without splitting raw HTML
      const parsed = parseSlideMarkdown(sec.content)

      // Diagram Resolution: explicit sec.diagram > diagram embedded in content > null (selective, not deterministic)
      const diagramCode =
        (sec.diagram && sec.diagram.trim()) ||
        parsed.extractedDiagram ||
        null

      // Segregate callouts so content balances symmetrically between left & right cards:
      // Left Card: Definitions, Theorems, Intuition, Pitfalls/Warnings, Self-Assessment
      // Right Card: Vector Diagram, Math formulas, Tables, Code Blocks, Worked Demonstrations/Examples
      const conceptCallouts: string[] = []
      const practicalCallouts: string[] = []

      parsed.callouts.forEach((calloutHtml) => {
        if (calloutHtml.includes('nb-callout-example')) {
          practicalCallouts.push(calloutHtml)
        } else {
          conceptCallouts.push(calloutHtml)
        }
      })

      // Add self-assessment to concept callouts if present
      if (sec.self_assessment && sec.self_assessment.length > 0) {
        conceptCallouts.push(
          `<div class="nb-callout nb-callout-quiz"><div class="nb-callout-header">❓ ACTIVE RECALL & SELF-ASSESSMENT</div><div class="nb-callout-body"><ul class="nb-ul" style="margin:0;padding-left:14px;">${sec.self_assessment.map((q) => `<li>${parseInlineMath(q)}</li>`).join('')}</ul></div></div>`,
        )
      }

      let objectivesHtml = ''
      if (sec.objectives && sec.objectives.length > 0) {
        objectivesHtml = `
          <div class="nb-slide-objectives">
            <span class="nb-obj-badge">🎯 OBJECTIVES:</span>
            <span class="nb-obj-text">${sec.objectives.map((o) => parseInlineMath(o)).join(' · ')}</span>
          </div>
        `
      }

      const leftColHtml = parsed.proseHtml || `<p class="nb-p">${sec.title}</p>`

      // Determine right column elements
      const hasSecondary =
        practicalCallouts.length > 0 ||
        parsed.mathCards.length > 0 ||
        parsed.tables.length > 0 ||
        parsed.codeBlocks.length > 0

      let diagramElementHtml = ''
      if (diagramCode) {
        const svg = renderDiagramSvg(diagramCode, {
          maxHeight: hasSecondary ? 200 : 310,
        })
        diagramElementHtml = `<div class="nb-diagram-svg-container">${svg}</div>`
      }

      // Secondary right items (Math cards, code blocks, tables, worked examples)
      const secondaryRightHtml = [
        ...parsed.mathCards,
        ...parsed.tables,
        ...parsed.codeBlocks,
        ...practicalCallouts,
      ].filter(Boolean).join('\n')

      const cardTitle = diagramCode
        ? '📐 SYSTEM ARCHITECTURE & VECTOR FLOW'
        : parsed.codeBlocks.length > 0
        ? '💻 CODE IMPLEMENTATION & PATTERNS'
        : parsed.mathCards.length > 0
        ? '📐 MATHEMATICAL FORMULATION & ANALYSIS'
        : practicalCallouts.length > 0
        ? '💡 WORKED EXAMPLE & APPLICATION'
        : '🔍 TECHNICAL SPECIFICATION & EVIDENCE'

      const isSingle = sec.layout === 'single' || (!diagramCode && !hasSecondary)
      const gridCls = isSingle ? 'nb-slide-grid nb-slide-grid-single' : 'nb-slide-grid'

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
              <span class="nb-slide-app-tag">${BRAND_MARK_SVG} <span style="margin-left:4px;">DENIZ STUDY DECK</span></span>
              <span class="nb-slide-divider">/</span>
              <span class="nb-slide-topic-tag">CHAPTER ${chIdx + 1} · ${ch.title || 'Chapter'}</span>
            </div>
            <span class="nb-slide-counter">SLIDE __SLIDE__ / __TOTAL__</span>
          </div>

          <div class="nb-slide-title-block">
            <h2 class="nb-slide-title">${chIdx + 1}.${sIdx + 1} ${sec.title || 'Core Topic'}</h2>
          </div>

          <div class="${gridCls}">
            <div class="nb-slide-col nb-slide-col-left">
              <div class="nb-card">
                <div class="nb-card-title">📌 CORE ARCHITECTURAL PRINCIPLES & THEORY</div>
                <div class="nb-card-body" style="display:flex;flex-direction:column;gap:6px;overflow:visible;word-break:break-word;overflow-wrap:break-word;">
                  ${objectivesHtml}
                  ${leftColHtml}
                  ${conceptCallouts.join('\n')}
                  ${isSingle && diagramElementHtml ? diagramElementHtml : ''}
                  ${isSingle && secondaryRightHtml ? secondaryRightHtml : ''}
                </div>
              </div>
            </div>
            ${
              isSingle
                ? ''
                : `<div class="nb-slide-col nb-slide-col-right">
                    <div class="nb-card">
                      <div class="nb-card-title">${cardTitle}</div>
                      <div class="nb-card-body" style="display:flex;flex-direction:column;gap:8px;height:100%;overflow:visible;word-break:break-word;overflow-wrap:break-word;">
                        ${diagramElementHtml}
                        ${secondaryRightHtml}
                      </div>
                    </div>
                  </div>`
            }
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
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    /* ── A4 Portrait Document Page (794px × 1123px) ────────── */
    .nb-page {
      width: 794px;
      height: 1123px;
      min-height: 1123px;
      max-height: 1123px;
      padding: 36px 48px 32px 48px;
      margin: 0 auto;
      background: #ffffff;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      page-break-after: always;
      break-after: page;
      position: relative;
      overflow: hidden;
      word-break: break-word;
      overflow-wrap: break-word;
    }

    /* ── Publication Cover Page (Ink-Efficient Academic Layout) ── */
    .nb-cover-page {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      color: #0f172a;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      position: relative;
      overflow: hidden;
    }

    .nb-cover-accent-top {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
      background: linear-gradient(90deg, #15803d 0%, #16a34a 50%, #4ade80 100%);
    }

    .nb-cover-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.5px solid #f1f5f9;
      padding-bottom: 12px;
      margin-top: 4px;
    }

    .nb-cover-brand {
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .nb-cover-tag {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 9.5px;
      font-weight: 700;
      line-height: 1.2;
      color: #15803d;
      background: #dcfce7;
      border: 1px solid #86efac;
      padding: 4px 13px;
      border-radius: 9999px;
      letter-spacing: 0.06em;
      text-align: center;
      box-sizing: border-box;
    }

    .nb-cover-main {
      padding: 24px 0 16px 0;
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }

    .nb-cover-portrait-hero {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      margin-bottom: 20px;
    }

    .nb-cover-crest-container {
      position: relative;
      display: inline-block;
    }

    .nb-cover-crest-card {
      background: linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%);
      border: 1.5px solid #86efac;
      box-shadow: 0 4px 14px rgba(22, 163, 74, 0.12);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .nb-cover-portrait-brand-wrap {
      margin-top: 14px;
      text-align: left;
    }

    .nb-cover-portrait-brand-title {
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.2em;
      color: #0f172a;
    }

    .nb-cover-portrait-brand-sub {
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.12em;
      color: #16a34a;
      text-transform: uppercase;
      margin-top: 2px;
    }

    .nb-cover-ribbon {
      width: 48px;
      height: 4px;
      background: #16a34a;
      border-radius: 2px;
    }

    .nb-cover-title {
      font-size: 28px;
      font-weight: 900;
      color: #0f172a;
      line-height: 1.2;
      margin: 0 0 10px 0;
      letter-spacing: -0.025em;
    }

    .nb-cover-subtitle {
      font-size: 14px;
      color: #475569;
      margin: 0 0 20px 0;
      line-height: 1.5;
      font-weight: 400;
    }

    .nb-cover-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 14px 20px;
      margin: 18px 0;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #16a34a;
      border-radius: 8px;
      padding: 16px 20px;
      box-sizing: border-box;
    }

    .nb-meta-item {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
    }

    .nb-meta-label {
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #15803d;
      font-weight: 800;
      margin-bottom: 3px;
      line-height: 1.2;
    }

    .nb-meta-val {
      font-size: 12.5px;
      font-weight: 600;
      color: #1e293b;
      line-height: 1.35;
      word-break: break-word;
    }

    .nb-cover-themes {
      margin-top: 16px;
    }

    .nb-themes-label {
      font-size: 9px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #64748b;
      margin-bottom: 8px;
    }

    .nb-themes-list {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .nb-theme-pill {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.2;
      padding: 4px 12px;
      background: #f0fdf4;
      color: #166534;
      border-radius: 6px;
      border: 1px solid #86efac;
      text-align: center;
      box-sizing: border-box;
    }

    .nb-cover-footer {
      border-top: 1.5px solid #f1f5f9;
      padding-top: 12px;
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #64748b;
    }

    /* ── Table of Contents Page ──────────────────────────────── */
    .nb-toc-header {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: #0f172a;
      border-bottom: 2.5px solid #16a34a;
      padding-bottom: 8px;
      margin-bottom: 20px;
    }

    .nb-toc-grid {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .nb-toc-chapter-header {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3.5px solid #16a34a;
      padding: 6px 12px;
      border-radius: 4px;
      margin-bottom: 6px;
    }

    .nb-toc-ch-num {
      font-size: 11px;
      font-weight: 800;
      color: #15803d;
      letter-spacing: 0.05em;
    }

    .nb-toc-ch-title {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
      flex: 1;
    }

    .nb-toc-sections {
      list-style: none;
      padding: 0 0 0 14px;
      margin: 0;
    }

    .nb-toc-sections li {
      display: flex;
      align-items: baseline;
      padding: 3.5px 0;
      font-size: 12px;
      color: #334155;
      border-bottom: 1px dotted #e2e8f0;
    }

    .nb-toc-sec-num {
      font-size: 11px;
      font-weight: 700;
      color: #16a34a;
      width: 32px;
      flex-shrink: 0;
    }

    .nb-toc-sec-title {
      flex: 1;
      color: #1e293b;
    }

    .nb-toc-page {
      font-size: 10px;
      color: #64748b;
      margin-left: 10px;
    }

    /* ── Content Pages Layout ────────────────────────────────── */
    .nb-page-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.5px;
      color: #15803d;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 5px;
      margin-bottom: 14px;
      height: 22px;
      flex-shrink: 0;
    }

    .nb-page-footer {
      margin-top: auto;
      border-top: 1px solid #e2e8f0;
      padding-top: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 8.5px;
      color: #64748b;
      height: 20px;
      flex-shrink: 0;
    }

    .nb-page-content-wrap {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }

    .nb-chapter-banner {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-top: 3.5px solid #16a34a;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 14px;
      flex-shrink: 0;
    }

    .nb-chapter-badge {
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #15803d;
      margin-bottom: 2px;
    }

    .nb-chapter-title {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 3px 0;
      letter-spacing: -0.015em;
    }

    .nb-chapter-summary {
      font-size: 11px;
      color: #475569;
      margin: 0;
      line-height: 1.45;
    }

    /* ── Section & Continuation Styles ───────────────────────── */
    .nb-section {
      margin-bottom: 14px;
    }

    .nb-section-header {
      display: flex;
      align-items: baseline;
      gap: 10px;
      border-bottom: 1.5px solid #dcfce7;
      padding-bottom: 5px;
      margin-top: 12px;
      margin-bottom: 9px;
      break-after: avoid;
      page-break-after: avoid;
    }

    .nb-section-continuation {
      display: flex;
      align-items: baseline;
      gap: 8px;
      border-bottom: 1px dashed #bbf7d0;
      padding-bottom: 4px;
      margin-bottom: 9px;
      font-size: 11px;
      color: #64748b;
      break-after: avoid;
      page-break-after: avoid;
    }

    .nb-section-num {
      font-size: 13px;
      font-weight: 800;
      color: #16a34a;
    }

    .nb-section-title {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
      flex: 1;
    }

    .nb-source-ref {
      font-size: 9px;
      color: #15803d;
      font-weight: 600;
      background: #dcfce7;
      padding: 2px 6px;
      border-radius: 4px;
      line-height: 1.2;
    }

    .nb-section-content {
      font-size: 12.5px;
      line-height: 1.48;
    }

    .nb-p {
      margin: 0 0 8px 0;
      color: #1e293b;
      line-height: 1.48;
      font-size: 12.5px;
    }

    .nb-h1, .nb-h2, .nb-h3, .nb-h4 {
      color: #0f172a;
      margin: 10px 0 4px 0;
      font-weight: 700;
      break-after: avoid;
      page-break-after: avoid;
    }

    .nb-h1 { font-size: 15px; }
    .nb-h2 { font-size: 13.5px; }
    .nb-h3 { font-size: 12.5px; }
    .nb-h4 { font-size: 11.5px; }

    .nb-ul, .nb-ol {
      margin: 0 0 8px 0;
      padding-left: 18px;
      color: #1e293b;
      font-size: 12.5px;
      line-height: 1.48;
    }

    .nb-ul li, .nb-ol li {
      margin-bottom: 3px;
    }

    .nb-inline-code, code:not(pre code) {
      font-family: "JetBrains Mono", Consolas, "SF Mono", Menlo, monospace;
      font-size: 0.88em;
      line-height: 1.2;
      vertical-align: baseline;
      background: #f1f5f9;
      color: #0f172a;
      padding: 1px 4px;
      border-radius: 3px;
      border: 1px solid #e2e8f0;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
    }

    /* ── First-Class Math Cards ──────────────────────────────── */
    .nb-math-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3.5px solid #16a34a;
      border-radius: 6px;
      padding: 9px 14px;
      margin: 8px 0;
      display: flex;
      justify-content: center;
      align-items: center;
      overflow-x: auto;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-math-card .katex-display {
      margin: 0 !important;
    }

    /* ── Differentiated Pedagogical Callout System ───────────── */
    .nb-callout {
      border-radius: 6px;
      padding: 8px 12px;
      margin: 8px 0;
      display: block;
      box-sizing: border-box;
      border: 1px solid;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-callout-header {
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 3px;
    }

    .nb-callout-body {
      font-size: 11.5px;
      line-height: 1.48;
    }

    /* Conceptual Intuition & Mental Models (Warm Amber) */
    .nb-callout-intuition {
      background: #FDFBF7;
      border: 1px solid #FDE68A;
      border-left: 3.5px solid #D97706;
      margin: 8px 0 8px 4px;
    }
    .nb-callout-intuition .nb-callout-header {
      color: #B45309;
    }
    .nb-callout-intuition .nb-callout-body {
      color: #451A03;
    }

    /* Pitfalls, Warnings & Misconceptions (Pale Alert Red) */
    .nb-callout-warning {
      background: #FEF2F2;
      border: 1px solid #FECACA;
      border-left: 3.5px solid #EF4444;
      padding: 7px 11px;
    }
    .nb-callout-warning .nb-callout-header {
      color: #DC2626;
    }
    .nb-callout-warning .nb-callout-body {
      color: #7F1D1D;
    }

    /* Active Recall & Self-Assessment (Clean Neutral Outline) */
    .nb-callout-quiz {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-left: 3.5px solid #64748B;
    }
    .nb-callout-quiz .nb-callout-header {
      color: #334155;
    }
    .nb-callout-quiz .nb-callout-body {
      color: #1E293B;
    }
    .nb-callout-quiz ul {
      margin: 4px 0 0 0;
      padding-left: 16px;
    }
    .nb-callout-quiz li {
      margin-bottom: 2px;
    }

    /* High-Yield Takeaway (Bold Structural Contrast Accent #0F172A) */
    .nb-callout-takeaway {
      background: #F8FAFC;
      border: 1px solid #CBD5E1;
      border-left: 4px solid #0F172A;
      padding: 9px 13px;
      margin: 10px 0 4px 0;
    }
    .nb-callout-takeaway .nb-callout-header {
      color: #0F172A;
      font-weight: 900;
      letter-spacing: 0.1em;
    }
    .nb-callout-takeaway .nb-callout-body {
      color: #0F172A;
      font-weight: 600;
    }

    /* Key Definition */
    .nb-callout-definition {
      background: #F0FDF4;
      border: 1px solid #BBF7D0;
      border-left: 3.5px solid #16A34A;
      padding: 7px 11px;
    }
    .nb-callout-definition .nb-callout-header {
      color: #15803D;
    }
    .nb-callout-definition .nb-callout-body {
      color: #14532D;
    }

    /* Worked Example */
    .nb-callout-example {
      background: #F0F9FF;
      border: 1px solid #BAE6FD;
      border-left: 3.5px solid #0284C7;
      padding: 7px 11px;
    }
    .nb-callout-example .nb-callout-header {
      color: #0369A1;
    }
    .nb-callout-example .nb-callout-body {
      color: #0C4A6E;
    }

    /* Theorem */
    .nb-callout-theorem {
      background: #F5F3FF;
      border: 1px solid #DDD6FE;
      border-left: 3.5px solid #6366F1;
      padding: 7px 11px;
    }
    .nb-callout-theorem .nb-callout-header {
      color: #4F46E5;
    }
    .nb-callout-theorem .nb-callout-body {
      color: #312E81;
    }

    .nb-objectives-box {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-left: 3.5px solid #16A34A;
      border-radius: 6px;
      padding: 6px 12px;
      margin: 6px 0 9px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-obj-label {
      display: block;
      font-size: 8px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #15803D;
      text-transform: uppercase;
      margin-bottom: 3px;
    }

    .nb-obj-list {
      margin: 0;
      padding-left: 16px;
      font-size: 11px;
      color: #334155;
      line-height: 1.45;
    }

    .nb-obj-list li {
      margin-bottom: 2px;
    }

    .nb-blockquote {
      margin: 8px 0;
      padding: 6px 12px;
      border-left: 3px solid #cbd5e1;
      background: #f8fafc;
      color: #334155;
      font-style: italic;
      font-size: 12px;
      border-radius: 0 4px 4px 0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    /* ── Tables ──────────────────────────────────────────────── */
    .nb-table-wrap {
      margin: 8px 0;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #e2e8f0;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10.5px;
      background: #ffffff;
    }

    .nb-table th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: left;
      padding: 6px 10px;
      border-bottom: 1.5px solid #cbd5e1;
      font-size: 10px;
      letter-spacing: 0.02em;
    }

    .nb-table td {
      padding: 5px 10px;
      border-bottom: 1px solid #f1f5f9;
      color: #334155;
    }

    .nb-table tr:nth-child(even) {
      background: #f8fafc;
    }

    /* ── Code Blocks (Muted Charcoal & Monospaced Scale) ─────── */
    .nb-code-block {
      background: #181825;
      color: #cdd6f4;
      border-radius: 6px;
      margin: 8px 0;
      overflow: hidden;
      font-size: 9pt;
      border: 1px solid rgba(0, 0, 0, 0.12);
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-code-header {
      background: #11111b;
      color: #86efac;
      padding: 4px 10px;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 0.08em;
      border-bottom: 1px solid rgba(255, 255, 255, 0.06);
    }

    .nb-code-block pre {
      margin: 0;
      padding: 9px 12px;
      overflow-x: auto;
      font-family: "JetBrains Mono", Consolas, monospace;
      line-height: 1.35;
      font-size: 9pt;
    }

    /* ── Diagrams ────────────────────────────────────────────── */
    .nb-diagram-card {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 9px 12px;
      margin: 10px 0;
      display: flex;
      flex-direction: column;
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .nb-diagram-card-title {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #16a34a;
      margin-bottom: 6px;
    }

    .nb-diagram-svg-container {
      width: 100%;
      min-height: 140px;
      max-height: 220px;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .nb-diagram-svg-container svg {
      max-width: 100%;
      max-height: 100%;
      height: auto;
      display: block;
      margin: auto;
    }
  `
}

/**
 * Builds the complete A4 portrait document pages HTML structure of the notebook.
 * Employs adaptive block packing and height budgeting to eliminate text clipping and split cards.
 */
export function generateNotebookBodyHtml(nb: CompiledNotebook): string {
  const chapters = nb.chapters || []
  const pages: string[] = []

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

  // Page 1: Publication Cover
  const coverHtml = `
    <div class="nb-page nb-cover-page">
      <div class="nb-cover-accent-top"></div>
      <div class="nb-cover-top">
        <div class="nb-cover-brand">
          ${getBrandLogoSvg(24)}
          <span style="margin-left:6px;letter-spacing:0.12em;font-weight:800;">DENIZ AI</span>
          <span style="color:#94a3b8;margin:0 6px;">·</span>
          <span>STUDY COMPANION</span>
        </div>
        <span class="nb-cover-tag">SYNTHESIS NOTEBOOK</span>
      </div>

      <div class="nb-cover-main">
        <div class="nb-cover-portrait-hero">
          <div class="nb-cover-crest-container">
            <div class="nb-cover-crest-card" style="width:100px;height:100px;border-radius:22px;">
              ${getBrandLogoSvg(80)}
            </div>
          </div>
          <div class="nb-cover-portrait-brand-wrap">
            <div class="nb-cover-portrait-brand-title">DENIZ AI</div>
            <div class="nb-cover-portrait-brand-sub">STUDY &amp; SYNTHESIS COMPANION</div>
          </div>
        </div>

        <div class="nb-cover-ribbon" style="margin:20px 0 22px 0;"></div>

        <h1 class="nb-cover-title" style="font-size:30px;margin-bottom:10px;">${nb.title || nb.document_title || 'Study Notebook'}</h1>
        <div class="nb-cover-subtitle" style="font-size:14.5px;margin-bottom:24px;">${nb.subtitle || 'Personalized Study, Synthesis &amp; Revision Guide'}</div>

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
        <span>Deniz · Knowledge + Technology Edition</span>
        <span>Designed for Deep Comprehension &amp; Long-Term Revision</span>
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
          <span>${BRAND_MARK_SVG} <span style="margin-left:4px;">DENIZ ·</span> ${nb.document_title || 'STUDY NOTEBOOK'}</span>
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

  // Content Pages: Block-packing page layout with strict orphan prevention and zero slicing
  const MAX_PAGE_CONTENT_PX = 830
  const CHAPTER_BANNER_PX = 100
  const MIN_SPACE_TO_START_SECTION = 220

  interface PageBlockItem {
    html: string
    estimatedHeight: number
    isSectionHeader?: boolean
    isTakeaway?: boolean
    sectionNum?: string
    sectionTitle?: string
  }

  chapters.forEach((ch, chIdx) => {
    const sections = ch.sections || []
    let currentBannerRendered = false
    let currentBlocks: PageBlockItem[] = []
    let currentPageUsedPx = 0

    const flushPage = () => {
      if (currentBlocks.length === 0) return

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
            <span>${BRAND_MARK_SVG} <span style="margin-left:4px;">DENIZ ·</span> ${nb.document_title || 'STUDY NOTEBOOK'}</span>
            <span>CHAPTER ${chIdx + 1}${currentBannerRendered ? ' (CONT.)' : ''}</span>
          </div>
          <div class="nb-page-content-wrap">
            ${bannerHtml}
            <div class="nb-chapter-body">
              ${currentBlocks.map((b) => b.html).join('\n')}
            </div>
          </div>
          <div class="nb-page-footer">
            <span>Deniz AI Study Companion · ${nb.title || 'Notebook'}</span>
            <span>Page __PAGE__ of __TOTAL__</span>
          </div>
        </div>
      `
      pages.push(contentPage)
      currentBlocks = []
      currentPageUsedPx = 0
      currentBannerRendered = true
    }

    sections.forEach((sec, sIdx) => {
      const secNumStr = `${chIdx + 1}.${sIdx + 1}`
      const secTitleStr = sec.title || 'Untitled Section'

      const pageBadge =
        sec.source_pages && sec.source_pages.length
          ? `<span class="nb-source-ref">p. ${sec.source_pages.join(', ')}</span>`
          : ''

      // Clean markdown and extract diagram
      let extractedDiagram = ''
      const cleanedContent = (sec.content || '').replace(
        /```(?:mermaid|flowchart|diagram)\s*\n([\s\S]*?)```/gi,
        (_, code) => {
          if (!extractedDiagram) extractedDiagram = code.trim()
          return ''
        },
      )

      const sectionItems: PageBlockItem[] = []

      // 1. Section Header Item
      sectionItems.push({
        html: `
          <header class="nb-section-header">
            <div class="nb-section-num">${secNumStr}</div>
            <h3 class="nb-section-title">${secTitleStr}</h3>
            ${pageBadge}
          </header>
        `,
        estimatedHeight: 48,
        isSectionHeader: true,
        sectionNum: secNumStr,
        sectionTitle: secTitleStr,
      })

      // 2. Learning Objectives Item (if any)
      if (sec.objectives && sec.objectives.length > 0) {
        sectionItems.push({
          html: `
            <div class="nb-objectives-box">
              <span class="nb-obj-label">🎯 LEARNING OBJECTIVES</span>
              <ul class="nb-obj-list">
                ${sec.objectives.map((obj) => `<li>${parseInlineMath(obj)}</li>`).join('')}
              </ul>
            </div>
          `,
          estimatedHeight: 28 + sec.objectives.length * 19,
        })
      }

      // 3. Atomic Markdown Blocks
      const contentBlocks = parseNotebookMarkdownBlocks(cleanedContent, sec.title)
      for (const b of contentBlocks) {
        sectionItems.push({
          html: b.html,
          estimatedHeight: b.estimatedHeight,
        })
      }

      // 4. Diagram Item (if any)
      const diagramCode =
        (sec.diagram && sec.diagram.trim()) ||
        extractedDiagram ||
        null
      if (diagramCode) {
        sectionItems.push({
          html: `
            <div class="nb-diagram-card">
              <div class="nb-diagram-card-title">📐 SYSTEM ARCHITECTURE &amp; CONCEPTUAL FLOW</div>
              <div class="nb-diagram-svg-container">${renderDiagramSvg(diagramCode, { maxHeight: 220 })}</div>
            </div>
          `,
          estimatedHeight: 230,
        })
      }

      // 5. Self-Assessment Item (if any)
      if (sec.self_assessment && sec.self_assessment.length > 0) {
        sectionItems.push({
          html: `
            <div class="nb-callout nb-callout-quiz">
              <div class="nb-callout-header">❓ ACTIVE RECALL &amp; SELF-ASSESSMENT</div>
              <div class="nb-callout-body">
                <ul class="nb-ul" style="margin-bottom:0;">
                  ${sec.self_assessment.map((q) => `<li>${parseInlineMath(q)}</li>`).join('')}
                </ul>
              </div>
            </div>
          `,
          estimatedHeight: 46 + sec.self_assessment.length * 20,
        })
      }

      // 6. High-Yield Takeaway Item (if any)
      if (sec.takeaway?.trim()) {
        sectionItems.push({
          html: `
            <div class="nb-callout nb-callout-takeaway">
              <div class="nb-callout-header">⚡ HIGH-YIELD TAKEAWAY</div>
              <div class="nb-callout-body">${parseInlineMath(sec.takeaway)}</div>
            </div>
          `,
          estimatedHeight: 52 + Math.ceil(sec.takeaway.length / 75) * 19,
          isTakeaway: true,
        })
      }

      // Total section height
      const totalSectionHeight = sectionItems.reduce((acc, it) => acc + it.estimatedHeight, 0)
      const currentCapacity = currentBannerRendered ? MAX_PAGE_CONTENT_PX : MAX_PAGE_CONTENT_PX - CHAPTER_BANNER_PX
      const remainingBudget = currentCapacity - currentPageUsedPx

      // Strict Section Orphan Prevention:
      // If there's already content on the page:
      if (currentPageUsedPx > 0) {
        // Condition A: not enough room to start a section + at least 2 substantive blocks
        if (remainingBudget < MIN_SPACE_TO_START_SECTION) {
          flushPage()
        }
        // Condition B: the whole section fits on a fresh page, but would be split if started on current page
        // with less than 50% of the section fitting here
        else if (totalSectionHeight <= MAX_PAGE_CONTENT_PX && remainingBudget < Math.min(360, totalSectionHeight * 0.5)) {
          flushPage()
        }
      }

      // Pack items into pages with lookahead orphan prevention
      let hasRenderedSectionHeaderOnCurrentPage = false
      let k = 0

      while (k < sectionItems.length) {
        const item = sectionItems[k]
        const capacity = currentBannerRendered ? MAX_PAGE_CONTENT_PX : MAX_PAGE_CONTENT_PX - CHAPTER_BANNER_PX

        // If this page starts without the section header, add continuation banner
        if (!hasRenderedSectionHeaderOnCurrentPage && !item.isSectionHeader) {
          const contHeader: PageBlockItem = {
            html: `
              <div class="nb-section-continuation">
                <span class="nb-section-num">${secNumStr}</span>
                <span class="nb-section-title">${secTitleStr} (Continued)</span>
              </div>
            `,
            estimatedHeight: 30,
          }
          currentBlocks.push(contHeader)
          currentPageUsedPx += 30
          hasRenderedSectionHeaderOnCurrentPage = true
        } else if (item.isSectionHeader) {
          hasRenderedSectionHeaderOnCurrentPage = true
        }

        // Check if item fits
        const fitsNormally = currentPageUsedPx + item.estimatedHeight <= capacity

        if (fitsNormally) {
          // Lookahead: If placing this item would leave ONLY the takeaway (or a small trailing block < 140px)
          // stranded on the next page, flush BEFORE this item so the takeaway has substantive preceding context!
          const remainingAfter = sectionItems.slice(k + 1)
          const remainingHeightAfter = remainingAfter.reduce((acc, it) => acc + it.estimatedHeight, 0)

          const wouldRemainingFit = currentPageUsedPx + item.estimatedHeight + remainingHeightAfter <= capacity + 45

          if (!wouldRemainingFit && remainingHeightAfter <= 140 && remainingAfter.length <= 2 && currentBlocks.length > 1) {
            // Flush now so `item` moves to the next page with the takeaway!
            flushPage()
            hasRenderedSectionHeaderOnCurrentPage = false
            continue
          }

          currentBlocks.push(item)
          currentPageUsedPx += item.estimatedHeight
          k++
        } else {
          // Doesn't fit normally:
          // Can we fit it with minor tolerance if it's the takeaway (the last item) to avoid an empty orphaned page?
          if (k === sectionItems.length - 1 && item.isTakeaway && currentPageUsedPx + item.estimatedHeight <= capacity + 55) {
            currentBlocks.push(item)
            currentPageUsedPx += item.estimatedHeight
            k++
          } else if (currentBlocks.length <= 1) {
            // First item on a fresh page must be placed even if it slightly exceeds capacity
            currentBlocks.push(item)
            currentPageUsedPx += item.estimatedHeight
            k++
          } else {
            // If the only thing placed from this section on the current page was the section header,
            // pull the section header off this page so it doesn't sit orphaned at the bottom!
            if (currentBlocks.length > 0 && currentBlocks[currentBlocks.length - 1].isSectionHeader) {
              const popped = currentBlocks.pop()!
              currentPageUsedPx -= popped.estimatedHeight
            }

            flushPage()
            hasRenderedSectionHeaderOnCurrentPage = false
            // item will be processed on next iteration on fresh page
          }
        }
      }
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
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = `${pageWidthPx}px`
  container.style.background = '#ffffff'
  container.style.color = '#0f2b48'
  container.style.zIndex = '-99999'
  container.style.opacity = '1'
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

    let isFirstPage = true

    // Render each slide/page into an exact A4 page with dynamic multi-page overflow protection
    for (let i = 0; i < pageEls.length; i++) {
      const pageEl = pageEls[i]
      const actualHeight = Math.max(pageEl.scrollHeight, pageEl.offsetHeight, pageHeightPx)
      const hasOverflow = actualHeight > pageHeightPx + 40

      if (hasOverflow) {
        // Multi-page slicing for overflowing content: NEVER LOSE OR CLIP TEXT!
        const fullCanvas = await html2canvas(pageEl, {
          scale: 2.0,
          useCORS: true,
          backgroundColor: '#ffffff',
          width: pageWidthPx,
          height: actualHeight,
          windowWidth: pageWidthPx,
          windowHeight: actualHeight,
          logging: false,
        })

        const sliceHeightPx = pageHeightPx
        const totalSlices = Math.ceil(actualHeight / sliceHeightPx)

        for (let s = 0; s < totalSlices; s++) {
          const sliceCanvas = document.createElement('canvas')
          sliceCanvas.width = fullCanvas.width
          sliceCanvas.height = Math.round(sliceHeightPx * 2.0)
          const ctx = sliceCanvas.getContext('2d')
          if (ctx) {
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height)
            const sourceY = Math.round(s * sliceHeightPx * 2.0)
            const sourceHeight = Math.min(fullCanvas.height - sourceY, Math.round(sliceHeightPx * 2.0))
            if (sourceHeight > 0) {
              ctx.drawImage(
                fullCanvas,
                0,
                sourceY,
                fullCanvas.width,
                sourceHeight,
                0,
                0,
                sliceCanvas.width,
                sourceHeight,
              )
            }
          }

          const imgData = sliceCanvas.toDataURL('image/jpeg', 0.95)
          if (!isFirstPage) {
            doc.addPage('a4', pdfOrientation)
          } else {
            isFirstPage = false
          }
          doc.addImage(imgData, 'JPEG', 0, 0, pdfPageW, pdfPageH, undefined, 'FAST')
        }
      } else {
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
        if (!isFirstPage) {
          doc.addPage('a4', pdfOrientation)
        } else {
          isFirstPage = false
        }
        doc.addImage(imgData, 'JPEG', 0, 0, pdfPageW, pdfPageH, undefined, 'FAST')
      }
    }

    const arrayBuffer = doc.output('arraybuffer')
    const bytes = new Uint8Array(arrayBuffer)
    const docTitle = nb.title || nb.document_title || 'Study Presentation'
    const suffix = isSlides ? 'slides' : 'notebook'
    const filename = `${safeFilename(docTitle)}-${suffix}.pdf`

    trackNotebookExported('pdf', nb.chapters?.length || 0)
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