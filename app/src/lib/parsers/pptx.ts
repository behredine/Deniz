// PPTX parser — unzip, read presentation.xml for slide order + slide text.

import JSZip from 'jszip'
import type { ParsedDocument, ParsedPage } from './common'
import { clean, countWords } from './common'

export async function parsePptx(file: File | ArrayBuffer): Promise<ParsedDocument> {
  const data = file instanceof File ? await file.arrayBuffer() : file
  const zip = await JSZip.loadAsync(data)

  const presXml = await zip.files['ppt/presentation.xml']?.async('text')
  const slides: { num: number; text: string }[] = []
  if (presXml) {
    const relsXml = await zip.files['ppt/_rels/presentation.xml.rels']?.async('text')
    const relToSlide = new Map<string, string>()
    if (relsXml) {
      const relRe = /<Relationship\b[^>]*>/gi
      let m: RegExpExecArray | null
      while ((m = relRe.exec(relsXml))) {
        const id = /Id="([^"]+)"/i.exec(m[0])?.[1]
        const target = /Target="([^"]+)"/i.exec(m[0])?.[1]
        if (id && target) {
          const numMatch = target.match(/slide(\d+)\.xml/i)
          if (numMatch) relToSlide.set(id, numMatch[1])
        }
      }
    }
    const idRe = /r:id="([^"]+)"/gi
    let m: RegExpExecArray | null
    while ((m = idRe.exec(presXml))) {
      const num = relToSlide.get(m[1])
      if (num) slides.push({ num: parseInt(num), text: '' })
    }
  }

  // If no presentation.xml parsed, discover slide files directly.
  if (slides.length === 0) {
    const slideNames = Object.keys(zip.files)
      .filter((f) => /ppt\/slides\/slide\d+\.xml$/i.test(f))
      .sort((a, b) => {
        const na = parseInt(/(\d+)/.exec(a)?.[1] ?? '0')
        const nb = parseInt(/(\d+)/.exec(b)?.[1] ?? '0')
        return na - nb
      })
    for (const s of slideNames) {
      const n = parseInt(/(\d+)/.exec(s)?.[1] ?? '0')
      slides.push({ num: n, text: '' })
    }
  }

  slides.sort((a, b) => a.num - b.num)

  for (const slide of slides) {
    const file = zip.files[`ppt/slides/slide${slide.num}.xml`]
    if (!file) continue
    const xml = await file.async('text')
    const texts: string[] = []
    const aRe = /<a:t>([\s\S]*?)<\/a:t>/gi
    let m: RegExpExecArray | null
    while ((m = aRe.exec(xml))) {
      texts.push(unescapeXml(m[1]))
    }
    slide.text = clean(texts.join(' '))
  }

  const pages: ParsedPage[] = slides
    .filter((s) => s.text.length > 0)
    .map((s, i) => ({ page_number: i + 1, text: s.text }))

  return {
    title: 'Untitled Presentation',
    pages,
    sections: [],
    chunks: [],
    word_count: pages.reduce((a, p) => a + countWords(p.text), 0),
  }
}

function unescapeXml(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
}