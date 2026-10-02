// Publication-grade Study Notebook PDF & Vector Print Engine.
// Provides 100% mathematically accurate KaTeX typesetting, active-learning
// presentation patterns (definitions, worked examples, comparison tables, takeaways),
// clean A4 pagination, and dual export paths:
// 1. Direct PDF file export via jsPDF + high-resolution canvas capture.
// 2. Native vector print-to-PDF via dedicated browser print engine.

import katex from 'katex'
import type { CompiledNotebook } from '../types'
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
 * Parses inline math ($...$ or \(...\)) in standard prose.
 */
export function parseInlineMath(text?: string): string {
  if (!text) return ''
  const placeholder = '___ESCAPED_DOLLAR___'
  let s = text.replace(/\\\$/g, placeholder)

  // Non-greedy inline math delimiter $...$
  s = s.replace(/(?<!\$)\$(?!\$)(.+?)(?<!\$)\$(?!\$)/g, (_, math: string) => {
    return renderMathToHtml(math, false)
  })

  // LaTeX inline delimiter \( ... \)
  s = s.replace(/\\\((.+?)\\\)/g, (_, math: string) => {
    return renderMathToHtml(math, false)
  })

  s = s.replace(new RegExp(placeholder, 'g'), '$')

  // Auto-detect and render any unwrapped LaTeX formulas (e.g. in takeaway summaries)
  if (s.includes('\\') && !s.includes('class="katex"') && /\\(frac|sqrt|hbar|omega|alpha|beta|gamma|theta|lambda|mu|pi|sigma|pm|approx|times|le|ge)\b/.test(s)) {
    s = s.replace(/([a-zA-Z0-9_^*+-]*\s*=\s*)?\\(frac|sqrt)\{[^{}]+\}(\{[^{}]+\})?(\s*\\?[a-zA-Z0-9_^*+-]+)*/g, (m) => {
      return renderMathToHtml(m, false)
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

    // Display Math $$ ... $$
    if (trimmed.startsWith('$$')) {
      closeList()
      closeTable()
      if (trimmed.endsWith('$$') && trimmed.length > 2) {
        const math = trimmed.slice(2, -2).trim()
        out.push(`<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`)
        continue
      }
      if (!inMath) {
        inMath = true
        mathBuffer = [trimmed.slice(2)]
      } else {
        inMath = false
        mathBuffer.push(trimmed.slice(0, -2))
        const math = mathBuffer.join('\n').trim()
        out.push(`<div class="nb-math-card">${renderMathToHtml(math, true)}</div>`)
        mathBuffer = []
      }
      continue
    }

    if (inMath) {
      if (trimmed.endsWith('$$')) {
        inMath = false
        mathBuffer.push(trimmed.slice(0, -2))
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

/**
 * Returns notebook CSS stylesheet optimized for both screen viewing and A4 print pagination.
 */
export function getNotebookStyles(): string {
  return `
    @page {
      size: A4 portrait;
      margin: 18mm 16mm 18mm 16mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      font-size: 13.5px;
      line-height: 1.6;
      color: #1e293b;
      background: #ffffff;
      margin: 0;
      padding: 0;
    }

    /* ── Cover Page ─────────────────────────────────────────── */
    .nb-cover {
      page-break-after: always;
      break-after: page;
      min-height: 250mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 20mm 10mm 15mm 10mm;
    }

    .nb-cover-top {
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 12px;
      margin-bottom: 24px;
    }

    .nb-cover-brand {
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.15em;
      text-transform: uppercase;
      color: #0284c7;
    }

    .nb-cover-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: center;
      padding: 20px 0;
    }

    .nb-cover-title {
      font-size: 30px;
      font-weight: 800;
      color: #0f172a;
      line-height: 1.15;
      margin: 0 0 12px 0;
      letter-spacing: -0.02em;
    }

    .nb-cover-subtitle {
      font-size: 15px;
      color: #64748b;
      margin: 0 0 24px 0;
      line-height: 1.5;
    }

    .nb-cover-accent {
      width: 48px;
      height: 4px;
      background: #0284c7;
      border-radius: 2px;
      margin-bottom: 28px;
    }

    .nb-cover-meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-bottom: 28px;
      background: #f8fafc;
      padding: 16px 20px;
      border-radius: 12px;
      border: 1px solid #e2e8f0;
    }

    .nb-meta-item {
      display: flex;
      flex-direction: column;
    }

    .nb-meta-label {
      font-size: 9.5px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #94a3b8;
      font-weight: 700;
    }

    .nb-meta-val {
      font-size: 13px;
      font-weight: 600;
      color: #1e293b;
      margin-top: 2px;
    }

    .nb-cover-themes {
      margin-top: 16px;
    }

    .nb-themes-label {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.1em;
      color: #0284c7;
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
      border-top: 1px solid #e2e8f0;
      padding-top: 14px;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #94a3b8;
    }

    /* ── Table of Contents ──────────────────────────────────── */
    .nb-toc-page {
      page-break-after: always;
      break-after: page;
      padding-top: 8mm;
      margin-bottom: 24px;
    }

    .nb-toc-header {
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: #0f172a;
      border-bottom: 2px solid #e2e8f0;
      padding-bottom: 8px;
      margin-bottom: 22px;
    }

    .nb-toc-grid {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .nb-toc-chapter {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 14px 18px;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-toc-chapter-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 10px;
      border-bottom: 1px solid #e2e8f0;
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
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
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
      color: #64748b;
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

    /* ── Chapter Headers ────────────────────────────────────── */
    .nb-chapter {
      page-break-before: always;
      break-before: page;
      margin-bottom: 28px;
    }

    .nb-chapter-banner {
      background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
      border: 1px solid #cbd5e1;
      border-left: 4px solid #0284c7;
      border-radius: 10px;
      padding: 16px 20px;
      margin-bottom: 22px;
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
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
      margin: 0 0 6px 0;
      line-height: 1.25;
    }

    .nb-chapter-summary {
      font-size: 12px;
      color: #64748b;
      margin: 0;
      font-style: italic;
      line-height: 1.5;
    }

    /* ── Sections ───────────────────────────────────────────── */
    .nb-section {
      margin-bottom: 26px;
      page-break-inside: auto;
    }

    .nb-section-header {
      display: flex;
      align-items: baseline;
      gap: 10px;
      border-bottom: 1.5px solid #e2e8f0;
      padding-bottom: 6px;
      margin-bottom: 14px;
      page-break-after: avoid;
      break-after: avoid;
    }

    .nb-section-num {
      font-size: 13px;
      font-weight: 800;
      color: #0284c7;
    }

    .nb-section-title {
      font-size: 15px;
      font-weight: 700;
      color: #0f172a;
      margin: 0;
      flex: 1;
    }

    .nb-source-ref {
      font-size: 10px;
      color: #94a3b8;
      font-weight: 600;
      background: #f1f5f9;
      padding: 2px 6px;
      border-radius: 4px;
    }

    .nb-section-content {
      font-size: 13px;
      line-height: 1.65;
    }

    /* ── Typography Elements ────────────────────────────────── */
    .nb-p {
      margin: 0 0 12px 0;
      color: #1e293b;
      text-align: justify;
    }

    .nb-h1, .nb-h2, .nb-h3, .nb-h4 {
      color: #0f172a;
      margin: 16px 0 8px 0;
      font-weight: 700;
      page-break-after: avoid;
      break-after: avoid;
    }

    .nb-h1 { font-size: 16px; }
    .nb-h2 { font-size: 14.5px; }
    .nb-h3 { font-size: 13.5px; }
    .nb-h4 { font-size: 12.5px; }

    .nb-ul, .nb-ol {
      margin: 0 0 12px 0;
      padding-left: 20px;
      color: #1e293b;
    }

    .nb-ul li, .nb-ol li {
      margin-bottom: 4px;
    }

    .nb-inline-code {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 11.5px;
      background: #f1f5f9;
      color: #0f172a;
      padding: 2px 5px;
      border-radius: 4px;
      border: 1px solid #e2e8f0;
    }

    /* ── Math Callout Cards ─────────────────────────────────── */
    .nb-math-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-left: 3.5px solid #0284c7;
      border-radius: 8px;
      padding: 12px 18px;
      margin: 14px 0;
      display: flex;
      justify-content: center;
      align-items: center;
      overflow-x: auto;
      page-break-inside: avoid;
      break-inside: avoid;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.02);
    }

    .nb-math-card .katex-display {
      margin: 0 !important;
    }

    /* ── Active Learning Callout Cards ──────────────────────── */
    .nb-callout {
      border-radius: 8px;
      padding: 12px 16px;
      margin: 14px 0;
      page-break-inside: avoid;
      break-inside: avoid;
      border: 1px solid;
    }

    .nb-callout-header {
      font-size: 9.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 5px;
    }

    .nb-callout-body {
      font-size: 12.5px;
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
      background: #f5f3ff;
      border-color: #ddd6fe;
      border-left: 3.5px solid #7c3aed;
    }
    .nb-callout-example .nb-callout-header {
      color: #7c3aed;
    }

    .nb-callout-takeaway {
      background: #f0fdf4;
      border-color: #bbf7d0;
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
      margin: 12px 0;
      padding: 8px 16px;
      border-left: 3px solid #cbd5e1;
      background: #f8fafc;
      color: #475569;
      font-style: italic;
      font-size: 12.5px;
      border-radius: 0 6px 6px 0;
    }

    /* ── Tables ─────────────────────────────────────────────── */
    .nb-table-wrap {
      margin: 14px 0;
      overflow-x: auto;
      page-break-inside: avoid;
      break-inside: avoid;
    }

    .nb-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
    }

    .nb-table th {
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 700;
      text-align: left;
      padding: 8px 12px;
      border-bottom: 1.5px solid #cbd5e1;
    }

    .nb-table td {
      padding: 7px 12px;
      border-bottom: 1px solid #f1f5f9;
      color: #334155;
    }

    .nb-table tr:nth-child(even) {
      background: #f8fafc;
    }

    /* ── Code Blocks ────────────────────────────────────────── */
    .nb-code-block {
      background: #0f172a;
      color: #f8fafc;
      border-radius: 8px;
      margin: 14px 0;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
      font-size: 11.5px;
    }

    .nb-code-header {
      background: #1e293b;
      color: #94a3b8;
      padding: 4px 12px;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.05em;
      border-bottom: 1px solid #334155;
    }

    .nb-code-block pre {
      margin: 0;
      padding: 12px;
      overflow-x: auto;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      line-height: 1.5;
    }
  `
}

/**
 * Builds the HTML content of the notebook.
 */
export function generateNotebookBodyHtml(nb: CompiledNotebook): string {
  const chapters = nb.chapters || []
  let chaptersHtml = ''

  chapters.forEach((ch, chIdx) => {
    let sectionsHtml = ''
    const sections = ch.sections || []

    sections.forEach((sec, sIdx) => {
      const pageBadge =
        sec.source_pages && sec.source_pages.length
          ? `<span class="nb-source-ref">Source: p. ${sec.source_pages.join(', ')}</span>`
          : ''

      const contentHtml = markdownToNotebookHtml(sec.content)

      const takeawayHtml = sec.takeaway?.trim()
        ? `<div class="nb-callout nb-callout-takeaway">
            <div class="nb-callout-header">KEY TAKEAWAY</div>
            <div class="nb-callout-body">${parseInlineMath(sec.takeaway)}</div>
           </div>`
        : ''

      sectionsHtml += `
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
    })

    chaptersHtml += `
      <section class="nb-chapter">
        <div class="nb-chapter-banner">
          <div class="nb-chapter-badge">CHAPTER ${chIdx + 1}</div>
          <h2 class="nb-chapter-title">${ch.title || 'Untitled Chapter'}</h2>
          ${ch.summary ? `<p class="nb-chapter-summary">${ch.summary}</p>` : ''}
        </div>
        <div class="nb-chapter-body">
          ${sectionsHtml}
        </div>
      </section>
    `
  })

  const themesHtml =
    nb.key_themes && nb.key_themes.length
      ? `<div class="nb-cover-themes">
          <div class="nb-themes-label">KEY FOCUS THEMES</div>
          <div class="nb-themes-list">
            ${nb.key_themes.map((t) => `<span class="nb-theme-pill">${parseInlineMath(t)}</span>`).join('')}
          </div>
         </div>`
      : ''

  let tocHtml = ''
  chapters.forEach((ch, chIdx) => {
    const sections = ch.sections || []
    tocHtml += `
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

  return `
  <!-- Cover Page -->
  <div class="nb-cover">
    <div class="nb-cover-top">
      <div class="nb-cover-brand">DENIZ AI · STUDY COMPANION & SYNTHESIS NOTEBOOK</div>
    </div>
    <div class="nb-cover-main">
      <h1 class="nb-cover-title">${nb.title || nb.document_title || 'Study Notebook'}</h1>
      <div class="nb-cover-subtitle">${nb.subtitle || 'Personalized Study, Synthesis & Revision Guide'}</div>
      <div class="nb-cover-accent"></div>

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
      <span>Generated with Deniz AI Active Learning Environment</span>
      <span>Designed for Deep Comprehension & Long-Term Revision</span>
    </div>
  </div>

  <!-- Table of Contents Page -->
  <div class="nb-toc-page">
    <div class="nb-toc-header">TABLE OF CONTENTS</div>
    <div class="nb-toc-grid">
      ${tocHtml}
    </div>
  </div>

  <!-- Chapters Content -->
  ${chaptersHtml}
  `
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
 */
export async function exportCompiledNotebookPdf(nb: CompiledNotebook): Promise<boolean> {
  const container = document.createElement('div')
  container.className = 'nb-pdf-export-container'
  container.style.position = 'fixed'
  container.style.left = '-9999px'
  container.style.top = '0'
  container.style.width = '794px' // exact A4 width at 96 DPI
  container.style.background = '#ffffff'
  container.style.color = '#1e293b'
  container.style.zIndex = '-9999'

  const styleEl = document.createElement('style')
  styleEl.innerHTML = getNotebookStyles()
  container.appendChild(styleEl)

  const contentWrap = document.createElement('div')
  contentWrap.innerHTML = generateNotebookBodyHtml(nb)
  container.appendChild(contentWrap)

  document.body.appendChild(container)

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready
    }
    await new Promise((r) => setTimeout(r, 200))

    const { jsPDF } = await import('jspdf')
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    })

    await doc.html(contentWrap, {
      x: 0,
      y: 0,
      width: 210, // A4 width in mm
      windowWidth: 794, // 210mm in px at 96 DPI
      autoPaging: 'text',
      html2canvas: {
        scale: 2.2, // Crisp 200+ DPI print quality
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
      },
    })

    const arrayBuffer = doc.output('arraybuffer')
    const bytes = new Uint8Array(arrayBuffer)
    const docTitle = nb.title || nb.document_title || 'Study Notebook'
    const filename = `${safeFilename(docTitle)}-study-notebook.pdf`

    return await savePdfBytes(bytes, filename)
  } finally {
    container.remove()
  }
}

/**
 * Opens a dedicated vector print view for native Chromium/WebView2 Vector PDF export.
 */
export function printCompiledNotebook(nb: CompiledNotebook): void {
  const headStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((el) => el.outerHTML)
    .join('\n')

  const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${nb.title || nb.document_title || 'Study Notebook'} — Print</title>
  ${headStyles}
  <style>
    ${getNotebookStyles()}
  </style>
</head>
<body>
  ${generateNotebookBodyHtml(nb)}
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

  return exportCompiledNotebookPdf(syntheticCompiled)
}

function safeFilename(s: string): string {
  return s.replace(/[^a-z0-9-]+/gi, '-').replace(/-+/g, '-').slice(0, 60) || 'notebook'
}