/**
 * Regression suite for the shared math pipeline.
 *
 * Every case is rendered through BOTH consumers - the on-screen renderer and
 * the A4 PDF renderer - and the two must agree. These cases each broke one of
 * the pipelines at some point, so they are the guard against the math engine
 * drifting apart again.
 *
 * Run with: npm run test:math
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { FormattedMessage } from '../../components/ai/FormattedMessage'
import { markdownToNotebookHtml } from '../notebookPdf'

interface MathCase {
  name: string
  markdown: string
  /** Substrings that must appear in the visible text once rendered. */
  expectVisible?: string[]
  /** Substrings that must never survive as literal, unrendered text. */
  expectNoRaw?: string[]
}

export const MATH_CASES: MathCase[] = [
  { name: 'inline basic', markdown: 'The energy is $E = mc^2$ in relativity.' },
  { name: 'inline subscript', markdown: 'The parameters $x_i$ and $w_1$ are learned.' },
  { name: 'inline frac', markdown: 'We compute $\\frac{a}{b}$ to get the ratio.' },
  { name: 'inline greek', markdown: 'The angle $\\theta$ and rate $\\alpha$ vary.' },
  { name: 'inline sum limits', markdown: 'The total $\\sum_{i=1}^{n} x_i$ converges.' },
  { name: 'display single line', markdown: '$$\\int_0^\\infty e^{-x} dx = 1$$' },
  {
    name: 'display multiline aligned',
    markdown: '$$\n\\begin{aligned}\na &= b + c \\\\\nd &= e + f\n\\end{aligned}$$',
    expectNoRaw: ['$$$$'],
  },
  { name: 'display bracket', markdown: '\\[ F = ma \\]' },
  { name: 'inline paren delim', markdown: 'So \\( x^2 \\) is positive.' },
  {
    name: 'currency is not math',
    markdown: 'The price rose from $100 to $250 this year.',
    expectVisible: ['$100', '$250'],
  },
  { name: 'currency decimal', markdown: 'It costs $5.50 today.', expectVisible: ['$5.50'] },
  {
    name: 'escaped dollar',
    markdown: 'The literal sign \\$100 should show as $100.',
    expectVisible: ['$100'],
    expectNoRaw: ['\\$100'],
  },
  { name: 'text command', markdown: 'We write $\\text{loss} = \\frac{1}{n}\\sum L_i$ here.' },
  { name: 'bare latex no delimiters', markdown: 'The value \\alpha > 0 always holds.' },
  { name: 'probability notation', markdown: 'The rule $P(A|B) = \\frac{P(A\\cap B)}{P(B)}$ applies.' },
  { name: 'bold markers inside math', markdown: 'The term $**x**^2$ is key.' },
  { name: 'two inline spans one line', markdown: 'First $a$ then $b$ end.' },
  {
    name: 'code fence keeps dollars',
    markdown: 'Example:\n```\ncost = $5\nprintf("%s", x)\n```',
    expectVisible: ['cost = $5'],
  },
  { name: 'matrix environment', markdown: '$$A = \\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix}$$' },
  { name: 'sqrt with norm subscript', markdown: 'The norm $\\|x\\|_2 = \\sqrt{x_1^2 + x_2^2}$ is used.' },
  {
    name: 'heading and block math together',
    markdown: '## Loss $\\mathcal{L}$\n\nText with $x^2$ and:\n\n$$\\frac{\\partial L}{\\partial w}$$',
  },
  { name: 'callout containing math', markdown: '> **Principle:** The gradient $\\nabla J$ must vanish.' },
  { name: 'list items containing math', markdown: '- First $a_1$\n- Second $b_2$ with $\\sum_i$' },
  { name: 'sqrt with parens', markdown: 'Use $\\sqrt(x)$ to take a root.' },
  { name: 'frac with parens', markdown: 'Use $\\frac(a)(b)$ to divide.' },
  { name: 'operator name normalisation', markdown: 'The block is $\\mathrm{softmax}(QK^T)$ and $\\mathrm{LayerNorm}(x)$.' },
  { name: 'unclosed inline dollar stays literal', markdown: 'A lone $ sign and $5 stays as written.' },
  { name: 'spaced inline math', markdown: 'The expression $ x + y = z $ has interior spaces.' },
  { name: 'math with text command', markdown: 'Revenue is $f(x) = \\text{total revenue}$ here.' },
  { name: 'math with multiword text', markdown: 'Formula is $\\text{Recall} = \\frac{TP}{TP + FN}$ for evaluation.' },
  { name: 'unicode math symbols', markdown: 'Given $x \\le 5$ and $A \\times B$ with $e \\approx 2.718$ and $x \\ne 0$.' },
  { name: 'display multiline bare backslashes', markdown: '$$\ny = W x + b \\\\\n\\hat{y} = \\sigma(y)\n$$' },
]

const ANNOTATION = /<annotation[\s\S]*?<\/annotation>/g

function visibleText(html: string): string {
  return html
    .replace(ANNOTATION, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

function normaliseForCompare(text: string): string {
  return text.replace(/\s+/g, '')
}

const KATEX_ERROR = /katex-error|ParseError|merror/

export interface MathTestResult {
  name: string
  screen: string
  pdf: string
  failures: string[]
}

/**
 * Runs every case through both renderers. A case fails when KaTeX reports an
 * error, when expected text is missing, when raw LaTeX leaks through, or when
 * the screen and PDF renderings disagree beyond whitespace and chrome.
 */
export function runMathTests(): MathTestResult[] {
  return MATH_CASES.map((testCase) => {
    const failures: string[] = []
    const screenHtml = renderToStaticMarkup(createElement(FormattedMessage, { content: testCase.markdown }))
    const pdfHtml = markdownToNotebookHtml(testCase.markdown)
    const screen = visibleText(screenHtml)
    const pdf = visibleText(pdfHtml)

    if (KATEX_ERROR.test(screenHtml)) failures.push('screen: KaTeX reported a parse error')
    if (KATEX_ERROR.test(pdfHtml)) failures.push('pdf: KaTeX reported a parse error')

    for (const needle of testCase.expectVisible ?? []) {
      if (!screen.includes(needle)) failures.push(`screen: missing expected text ${JSON.stringify(needle)}`)
      if (!pdf.includes(needle)) failures.push(`pdf: missing expected text ${JSON.stringify(needle)}`)
    }

    for (const needle of testCase.expectNoRaw ?? []) {
      if (screen.includes(needle)) failures.push(`screen: leaked raw ${JSON.stringify(needle)}`)
      if (pdf.includes(needle)) failures.push(`pdf: leaked raw ${JSON.stringify(needle)}`)
    }

    // Both renderers must agree on the math itself. Ignore whitespace and the
    // chrome each renderer adds (the "Code"/"Copy" affordance, callout labels).
    const stripChrome = (t: string) =>
      normaliseForCompare(t)
        .replace(/copy/gi, '')
        .replace(/code/gi, '')
        .replace(/(core|active|key|warning|quiz)[a-z]*/gi, '')
        .replace(/[📐📝💡❓⚠️✅🎯]/gu, '')
    if (stripChrome(screen) !== stripChrome(pdf)) {
      failures.push(`screen/pdf disagree:\n      screen: ${screen}\n      pdf:    ${pdf}`)
    }

    return { name: testCase.name, screen, pdf, failures }
  })
}

export function summariseMathTests(results: MathTestResult[]): string {
  const failed = results.filter((r) => r.failures.length > 0)
  const lines = results.map((r) => {
    if (r.failures.length === 0) return `PASS  ${r.name}`
    return `FAIL  ${r.name}\n      ${r.failures.join('\n      ')}`
  })
  lines.push('', `${results.length} cases, ${failed.length} failing`)
  return lines.join('\n')
}