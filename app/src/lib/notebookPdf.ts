// Personalized study notebook → standalone PDF export (pdf-lib).
// Produces a paginated A4 document; sanitizes text to WinAnsi so the
// built-in Helvetica fonts can encode everything safely.

import { PDFDocument, StandardFonts, rgb, type PDFFont } from 'pdf-lib'
import { formatDuration } from './platform'

export interface NotebookPdfData {
  docTitle: string
  author?: string
  totals: { time_s: number; questions: number; pages_visited: number }
  sections: { title: string; level: number; start_page?: number }[]
  weak: { name: string; confidence: number; quiz_correct: number; quiz_total: number; times_asked: number; explanations: number; definition?: string }[]
  strong: { name: string }[]
  mistakes: { question: string; correct?: string }[]
  attempts: { score: number; total: number; correct: number; completed_at: string }[]
}

const SWATCH = rgb(0.01, 0.52, 0.78) // deep sea azure accent
const ROSE = rgb(0.85, 0.26, 0.35)
const GREY = rgb(0.42, 0.45, 0.52)
const DARK = rgb(0.12, 0.13, 0.16)
const LIGHT = rgb(0.95, 0.95, 0.98)

const PAGE_W = 595.28 // A4 portrait (pt)
const PAGE_H = 841.89
const MARGIN = 48
const BODY_W = PAGE_W - MARGIN * 2

export async function exportNotebookPdf(nb: NotebookPdfData): Promise<void> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`${nb.docTitle} — Study Notebook`)
  pdf.setCreator('Deniz')
  pdf.setProducer('Deniz')

  const fontB = await pdf.embedFont(StandardFonts.HelveticaBold)
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const fontI = await pdf.embedFont(StandardFonts.HelveticaOblique)

  let page = pdf.addPage([PAGE_W, PAGE_H])
  let y = PAGE_H - MARGIN

  const push = async (probe: () => number) => {
    if (y - probe() < MARGIN) {
      page = pdf.addPage([PAGE_W, PAGE_H])
      y = PAGE_H - MARGIN
    }
  }

  const body = async (text: string, size = 9.5, color = DARK, fontF: PDFFont = font, indent = 0) => {
    const lines = wrap(text, fontF, size, BODY_W - indent)
    for (const line of lines) {
      await push(() => size + 2)
      page.drawText(line, { x: MARGIN + indent, y: y, size, font: fontF, color })
      y -= size + 3.2
    }
  }

  const startPageWith = async (title: string) => {
    await push(() => 110)
    page.drawRectangle({ x: MARGIN, y: y, width: BODY_W, height: 26, color: LIGHT })
    page.drawText(title.toUpperCase(), { x: MARGIN + 12, y: y + 8, size: 11, font: fontB, color: DARK })
    y -= 26 + 14
  }

  // ── Cover header ──────────────────────────────────────────────
  page.drawText('DENIZ  ·  STUDY NOTEBOOK', { x: MARGIN, y: y, size: 9, font: fontB, color: GREY })
  y -= 22
  const titleLines = wrap(nb.docTitle, fontB, 22, BODY_W)
  for (const line of titleLines) {
    await push(() => 26)
    page.drawText(line, { x: MARGIN, y: y, size: 22, font: fontB, color: DARK })
    y -= 27
  }
  if (nb.author) {
    page.drawText(nb.author, { x: MARGIN, y: y, size: 11, font: fontI, color: GREY })
    y -= 16
  }
  page.drawRectangle({ x: MARGIN, y: y - 2, width: 56, height: 2.5, color: SWATCH })
  y -= 20

  const meta = [
    `Study time: ${formatDuration(nb.totals.time_s)}`,
    `Questions asked: ${nb.totals.questions}`,
    `Pages covered: ${nb.totals.pages_visited}`,
    `Personalized summary generated ${new Date().toLocaleDateString()}`,
  ]
  for (const m of meta) {
    await push(() => 18)
    page.drawText(ascii(m), { x: MARGIN, y: y, size: 9.5, font: font, color: GREY })
    y -= 15
  }
  y -= 8

  // ── 2. Knowledge map ──────────────────────────────────────────
  if (nb.sections.length) {
    await startPageWith('Knowledge map')
    for (const s of nb.sections) {
      const indent = Math.min(s.level, 4) * 12
      await body(`${s.level <= 1 ? '>' : '-'}  ${s.title}${s.start_page ? `  (p.${s.start_page})` : ''}`, 9, DARK, font, indent)
    }
    y -= 6
  }

  // ── 3. Weak / prioritized concepts ────────────────────────────
  if (nb.weak.length) {
    await startPageWith('Concepts I struggled with — prioritized')
    for (const w of nb.weak) {
      await push(() => 64)
      page.drawText(ascii(w.name), { x: MARGIN, y: y, size: 10.5, font: fontB, color: DARK })
      const pctLabel = `${Math.round(w.confidence * 100)}% confidence`
      page.drawText(pctLabel, { x: MARGIN + BODY_W - fontB.widthOfTextAtSize(pctLabel, 8), y: y + 1, size: 8, font: fontB, color: ROSE })
      y -= 12
      page.drawRectangle({ x: MARGIN, y: y, width: BODY_W, height: 3, color: rgb(0.88, 0.89, 0.93) })
      page.drawRectangle({ x: MARGIN, y: y, width: BODY_W * clamp01(w.confidence), height: 3, color: ROSE })
      y -= 10
      const stats: string[] = []
      if (w.quiz_total > 0) stats.push(`quiz ${w.quiz_correct}/${w.quiz_total}`)
      if (w.times_asked > 0) stats.push(`asked ${w.times_asked}x`)
      if (w.explanations > 0) stats.push(`explained ${w.explanations}x`)
      if (stats.length) {
        await body(stats.join('  ·  '), 8, GREY, fontI)
      }
      if (w.definition) {
        await body(ascii(w.definition), 9, DARK, font)
        y -= 2
      } else {
        y -= 4
      }
    }
    y -= 6
  }

  // ── 4. Strong foundations ─────────────────────────────────────
  if (nb.strong.length) {
    await startPageWith('Strong foundations')
    const chips = nb.strong.map((s) => s.name).join('   ·   ')
    await body(ascii(chips), 9.5, DARK)
    await body('', 4)
    y -= 6
  }

  // ── 5. Common mistakes ────────────────────────────────────────
  if (nb.mistakes.length) {
    await startPageWith('Common mistakes')
    for (const m of nb.mistakes.slice(0, 10)) {
      await push(() => 30)
      page.drawCircle({ x: MARGIN + 3, y: y + 3, size: 2, color: ROSE })
      await body(ascii(m.question), 9.5, DARK, font, 10)
      if (m.correct) {
        await body(`Correct: ${ascii(m.correct)}`, 8.5, GREY, fontI, 10)
        y -= 2
      }
      y -= 3
    }
    y -= 6
  }

  // ── 6. Quiz performance ───────────────────────────────────────
  if (nb.attempts.length) {
    await startPageWith('Quiz performance')
    for (const a of nb.attempts.slice(0, 12)) {
      await push(() => 20)
      page.drawText(`${a.correct}/${a.total}`, { x: MARGIN, y: y + 2, size: 9, font: fontB, color: DARK })
      page.drawRectangle({ x: MARGIN + 38, y: y, width: BODY_W - 38 - 90, height: 5, color: rgb(0.9, 0.91, 0.95) })
      page.drawRectangle({ x: MARGIN + 38, y: y, width: (BODY_W - 38 - 90) * clamp01(a.score), height: 5, color: SWATCH })
      page.drawText(new Date(a.completed_at).toLocaleDateString(), { x: PAGE_W - MARGIN - font.widthOfTextAtSize(new Date(a.completed_at).toLocaleDateString(), 8), y: y + 2, size: 8, font: font, color: GREY })
      y -= 9
    }
  }

  // ── Footer page numbers ───────────────────────────────────────
  const pageCount = pdf.getPageCount()
  for (let i = 0; i < pageCount; i++) {
    const p = pdf.getPage(i)
    p.drawText(`Deniz · Study Notebook · page ${i + 1} of ${pageCount}`, {
      x: MARGIN,
      y: 24,
      size: 7.5,
      font,
      color: GREY,
    })
  }

  const bytes = await pdf.save()
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeFilename(nb.docTitle)}-notebook.pdf`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = []
  for (const paragraph of ascii(text).split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      const probe = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(probe, size) > width && line) {
        out.push(line)
        line = word
      } else {
        line = probe
      }
    }
    if (line) out.push(line)
  }
  return out.length ? out : ['']
}

// Map common unicode punctuation to WinAnsi-safe ASCII.
function ascii(s: string): string {
  return s
    .replace(/[\u2018\u2019\u201A\u2039\u203A]/g, "'")
    .replace(/[\u201C\u201D\u201E\u00AB\u00BB]/g, '"')
    .replace(/[\u2013]/g, '-')
    .replace(/[\u2014]/g, '--')
    .replace(/[\u2026]/g, '...')
    .replace(/[\u00A0]/g, ' ')
    .replace(/[\u00D7]/g, 'x')
    .replace(/[\u00B7]/g, '-')
    .replace(/[\u25B8\u25BA\u27A4\u2192\u25B6]/g, '>')
    .replace(/[\u2713\u2714]/g, 'ok')
    .replace(/[\u2620\u26A0]/g, '!')
    .replace(/[^\x00-\xFF]/g, '?')
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n))
}

function safeFilename(s: string): string {
  return s.replace(/[^a-z0-9-]+/gi, '-').replace(/-+/g, '-').slice(0, 60) || 'notebook'
}