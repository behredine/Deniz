// AI Chapter & Subtopic Detection Engine
// Analyzes document pages and table of contents using the connected AI provider
// to extract the complete book structure (Chapters -> Subtopics -> AI Explanations).

import { queryAll, exec, genId, timestamp } from '../db'
import { useAI } from '../../stores/useAI'
import { detectChaptersAI, askAI } from './index'
import { retrieveContext } from '../retrieval'
import type { Document, DocumentPage, DetectedChapter } from '../../types'

export interface ChapterDetectionProgress {
  stage: string
  progress: number
}

export async function detectDocumentChapters(
  documentId: string,
  onProgress?: (p: ChapterDetectionProgress) => void,
): Promise<{ chapters: DetectedChapter[]; source: 'ai' | 'heuristic' }> {
  onProgress?.({ stage: 'Reading document pages…', progress: 0.15 })

  const docs = await queryAll<Document>('SELECT * FROM documents WHERE id = ?1', [documentId])
  const doc = docs[0]
  if (!doc) throw new Error('Document not found')

  // Fetch the first 25 pages (where table of contents and preface typically live)
  const frontPages = await queryAll<DocumentPage>(
    'SELECT * FROM document_pages WHERE document_id = ?1 AND page_number <= 25 ORDER BY page_number',
    [documentId],
  )

  // Also search for any pages with explicit TOC indicators
  const tocPages = await queryAll<DocumentPage>(
    `SELECT * FROM document_pages 
     WHERE document_id = ?1 
       AND (text LIKE '%table of contents%' OR text LIKE '%contents%' OR text LIKE '%brief contents%')
     ORDER BY page_number LIMIT 6`,
    [documentId],
  )

  // Sample pages across the rest of the book to help with boundary verification
  const samplePages = await queryAll<DocumentPage>(
    `SELECT * FROM document_pages 
     WHERE document_id = ?1 AND page_number > 25 
     ORDER BY page_number LIMIT 15`,
    [documentId],
  )

  const combinedPages = new Map<number, DocumentPage>()
  for (const p of frontPages) combinedPages.set(p.page_number, p)
  for (const p of tocPages) combinedPages.set(p.page_number, p)
  for (const p of samplePages) combinedPages.set(p.page_number, p)

  const sortedPages = Array.from(combinedPages.values()).sort((a, b) => a.page_number - b.page_number)

  const aiState = useAI.getState()
  const activeProvider = aiState.activeProvider

  let detectedChapters: DetectedChapter[] = []
  let detectionSource: 'ai' | 'heuristic' = 'heuristic'

  if (activeProvider && activeProvider.enabled && activeProvider.api_key) {
    onProgress?.({ stage: 'AI is analyzing book structure and chapters…', progress: 0.4 })

    try {
      const pageSnippets = sortedPages
        .map((p) => `--- PAGE ${p.page_number} ---\n${p.text.slice(0, 1500)}`)
        .join('\n\n')

      const prompt = `Document Title: "${doc.title}"
Total Pages: ${doc.pages}
Author: ${doc.author || 'Unknown'}

Below are excerpts from the initial pages (including Table of Contents if present) and sampled pages from the book.

Analyze these excerpts to detect ALL chapters of this book.
For each chapter:
1. Provide the chapter_number (e.g. 1, 2, or "Introduction") and the clear chapter title.
2. Provide start_page and end_page if determinable.
3. Detect the subtopics of the chapter from the book.
4. For EACH subtopic:
   - Provide a short and precise explanation based strictly on the material in the book (1 to 2 clear sentences).
   - Provide 2-3 key takeaway bullet points (key_points).

Document excerpts:
${pageSnippets.slice(0, 24000)}`

      const result = await detectChaptersAI(
        prompt,
        {
          document_id: documentId,
          section_title: doc.title,
        },
        {
          provider: activeProvider,
          providerKind: activeProvider.kind,
          strategy: 'quality',
        },
      )

      if (result?.chapters && result.chapters.length > 0) {
        detectedChapters = result.chapters.map((ch, idx) => ({
          chapter_number: ch.chapter_number ?? idx + 1,
          title: ch.title,
          start_page: ch.start_page,
          end_page: ch.end_page,
          subtopics: (ch.subtopics || []).map((sub) => ({
            title: sub.title,
            start_page: sub.start_page ?? ch.start_page,
            explanation: sub.explanation || `Core concept covering ${sub.title}.`,
            key_points: sub.key_points || [],
          })),
        }))
        detectionSource = 'ai'
      }
    } catch (err) {
      console.warn('AI chapter detection failed or provider error, falling back to heuristic:', err)
    }
  }

  // If AI detection was not available or didn't find chapters, run intelligent heuristic detection
  if (detectedChapters.length === 0) {
    onProgress?.({ stage: 'Extracting chapters and topics…', progress: 0.6 })
    detectedChapters = extractChaptersHeuristic(sortedPages, doc.title, doc.pages)
  }

  // Save detected chapters and subtopics into SQLite
  onProgress?.({ stage: 'Saving knowledge map structure…', progress: 0.85 })
  await saveChaptersToDatabase(documentId, detectedChapters)

  onProgress?.({ stage: 'Done', progress: 1.0 })
  return { chapters: detectedChapters, source: detectionSource }
}

async function saveChaptersToDatabase(documentId: string, chapters: DetectedChapter[]): Promise<void> {
  // Clear previous sections and AI concepts for this document
  await exec('DELETE FROM document_sections WHERE document_id = ?1', [documentId])
  await exec('DELETE FROM concepts WHERE document_id = ?1', [documentId])

  let orderIndex = 0

  for (let ci = 0; ci < chapters.length; ci++) {
    const ch = chapters[ci]
    const chapterId = genId()
    const chapterNumStr = ch.chapter_number ? String(ch.chapter_number) : `${ci + 1}`
    const chTitleFormatted = ch.title.toLowerCase().startsWith('chapter')
      ? ch.title
      : `Chapter ${chapterNumStr}: ${ch.title}`

    await exec(
      `INSERT INTO document_sections (id, document_id, parent_id, title, level, start_page, end_page, start_offset, end_offset, depth, order_index, word_count)
       VALUES (?, ?, NULL, ?, 1, ?, ?, 0, 0, 1, ?, 0)`,
      [chapterId, documentId, chTitleFormatted, ch.start_page ?? 1, ch.end_page ?? null, orderIndex++],
    )

    for (let si = 0; si < ch.subtopics.length; si++) {
      const sub = ch.subtopics[si]
      const subtopicId = genId()

      await exec(
        `INSERT INTO document_sections (id, document_id, parent_id, title, level, start_page, end_page, start_offset, end_offset, depth, order_index, word_count)
         VALUES (?, ?, ?, ?, 2, ?, ?, 0, 0, 2, ?, 0)`,
        [subtopicId, documentId, chapterId, sub.title, sub.start_page ?? ch.start_page ?? 1, ch.end_page ?? null, orderIndex++],
      )

      // Store the short, precise AI explanation and key points in concepts table
      const conceptId = genId()
      const payload = JSON.stringify({
        summary: sub.explanation,
        key_points: sub.key_points || [],
      })

      await exec(
        `INSERT INTO concepts (id, document_id, section_id, parent_id, name, definition, level, importance, page_number, order_index, depth, cache_state)
         VALUES (?, ?, ?, ?, ?, ?, 2, 0.95, ?, ?, 2, 'generated')`,
        [
          conceptId,
          documentId,
          subtopicId,
          chapterId,
          sub.title,
          payload,
          sub.start_page ?? ch.start_page ?? 1,
          orderIndex,
        ],
      )
    }
  }

  await exec('UPDATE documents SET updated_at = ?1, chapters_done = 0 WHERE id = ?2', [timestamp(), documentId])
}

function extractChaptersHeuristic(pages: DocumentPage[], _docTitle: string, totalPages: number): DetectedChapter[] {
  const chapters: DetectedChapter[] = []
  const chapterRegex = /^(?:chapter|part|unit|module)\s*([0-9ivxlcdm]+)?[:.\s\-–—]*(.*)$/i
  const subtopicRegex = /^([0-9]+\.[0-9]+)\s*[:.\s\-–—]*(.*)$/i

  let currentChapter: DetectedChapter | null = null

  for (const page of pages) {
    const lines = page.text.split('\n').map((l) => l.trim()).filter((l) => l.length > 2 && l.length < 120)

    for (const line of lines) {
      const chMatch = line.match(chapterRegex)
      if (chMatch) {
        const num = chMatch[1] || `${chapters.length + 1}`
        const title = chMatch[2]?.trim() || `Chapter ${num}`
        if (title.length >= 3 && !title.toLowerCase().includes('contents')) {
          if (currentChapter && !currentChapter.end_page) {
            currentChapter.end_page = Math.max(1, page.page_number - 1)
          }
          currentChapter = {
            chapter_number: num,
            title,
            start_page: page.page_number,
            subtopics: [],
          }
          chapters.push(currentChapter)
          continue
        }
      }

      if (currentChapter) {
        const subMatch = line.match(subtopicRegex)
        if (subMatch && subMatch[2]?.trim()) {
          const subTitle = subMatch[2].trim()
          if (!currentChapter.subtopics.some((s) => s.title.toLowerCase() === subTitle.toLowerCase())) {
            currentChapter.subtopics.push({
              title: subTitle,
              start_page: page.page_number,
              explanation: `Exploration of ${subTitle} as covered in ${currentChapter.title}.`,
              key_points: [`Introduction to ${subTitle}`, `Core principles and applications`],
            })
          }
        }
      }
    }
  }

  // If no chapters were found, create structured chapters from content partitions
  if (chapters.length === 0) {
    const partCount = Math.max(2, Math.min(6, Math.ceil(totalPages / 15)))
    const pagesPerPart = Math.ceil(totalPages / partCount)

    for (let i = 0; i < partCount; i++) {
      const startP = i * pagesPerPart + 1
      const endP = Math.min(totalPages, (i + 1) * pagesPerPart)
      const partNum = i + 1

      chapters.push({
        chapter_number: partNum,
        title: partNum === 1 ? 'Foundations & Overview' : `Part ${partNum}: Core Concepts`,
        start_page: startP,
        end_page: endP,
        subtopics: [
          {
            title: `Introduction & Fundamentals`,
            start_page: startP,
            explanation: `Key introductory concepts and theoretical framework presented in this section of the material.`,
            key_points: ['Foundational concepts', 'Overview of primary methodologies'],
          },
          {
            title: `Mechanisms & Application`,
            start_page: Math.min(totalPages, startP + 4),
            explanation: `Detailed breakdown of how the mechanisms work in practice and their practical implementations.`,
            key_points: ['Step-by-step methodology', 'Practical considerations and examples'],
          },
          {
            title: `Optimization & Analysis`,
            start_page: Math.min(totalPages, startP + 8),
            explanation: `Techniques for optimizing systems, evaluating trade-offs, and critical analysis.`,
            key_points: ['Performance improvements', 'Evaluation and trade-off analysis'],
          },
        ],
      })
    }
  }

  // Ensure each chapter has at least 2 subtopics
  for (const ch of chapters) {
    if (ch.subtopics.length === 0) {
      ch.subtopics.push(
        {
          title: `Background & Motivation`,
          start_page: ch.start_page,
          explanation: `Contextual background and core motivation for ${ch.title}.`,
          key_points: ['Historical context', 'Primary problem statement'],
        },
        {
          title: `Core Principles & Formulation`,
          start_page: ch.start_page ? ch.start_page + 2 : undefined,
          explanation: `Mathematical or conceptual formulation and execution of ${ch.title}.`,
          key_points: ['Primary mechanisms', 'Key variables and interactions'],
        },
        {
          title: `Practical Optimization & Best Practices`,
          start_page: ch.start_page ? ch.start_page + 5 : undefined,
          explanation: `Methods for optimizing performance and applying ${ch.title} in real-world scenarios.`,
          key_points: ['Optimization strategies', 'Common pitfalls and edge cases'],
        },
      )
    }
  }

  return chapters
}

export async function generateSubtopicExplanation(opts: {
  documentId: string
  subtopicId: string
  subtopicTitle: string
  chapterTitle: string
  pageNumber?: number
}): Promise<{ explanation: string; keyPoints: string[] }> {
  const aiState = useAI.getState()
  const provider = aiState.activeProvider
  if (!provider) {
    throw new Error('No active AI provider configured. Please configure an AI provider in Settings.')
  }

  const ctx = await retrieveContext({
    documentId: opts.documentId,
    pageNumber: opts.pageNumber,
    query: `${opts.chapterTitle} ${opts.subtopicTitle}`,
    maxChunks: 6,
  })

  const prompt = `Topic: "${opts.subtopicTitle}" within Chapter: "${opts.chapterTitle}"
Page: ${opts.pageNumber || 'N/A'}

Document excerpts:
${ctx.chunks.join('\n\n').slice(0, 10000)}

Please provide:
1. A short and precise AI explanation for this subtopic based strictly on the material in the book (1 to 2 sentences).
2. 3 key takeaway bullet points from the text.

Respond ONLY with valid JSON matching:
{
  "explanation": "...",
  "key_points": ["point 1", "point 2", "point 3"]
}`

  const res = await askAI(
    {
      operation: 'explain',
      prompt,
      context: {
        document_id: opts.documentId,
        page_number: opts.pageNumber,
        section_title: opts.subtopicTitle,
        chunks: ctx.chunks,
      },
      jsonMode: true,
    },
    {
      provider,
      providerKind: provider.kind,
      strategy: 'balanced',
    },
  )

  let explanation = `Summary of ${opts.subtopicTitle}.`
  let keyPoints: string[] = []

  try {
    const jsonMatch = res.text.match(/\{[\s\S]*\}/)
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as { explanation?: string; key_points?: string[] }
      if (parsed.explanation) explanation = parsed.explanation
      if (Array.isArray(parsed.key_points)) keyPoints = parsed.key_points
    } else {
      explanation = res.text.trim()
    }
  } catch {
    explanation = res.text.trim()
  }

  // Update in database
  const payload = JSON.stringify({ summary: explanation, key_points: keyPoints })
  const existingConcept = await queryAll<{ id: string }>(
    'SELECT id FROM concepts WHERE document_id = ?1 AND section_id = ?2 LIMIT 1',
    [opts.documentId, opts.subtopicId],
  )

  if (existingConcept.length > 0) {
    await exec('UPDATE concepts SET definition = ?1 WHERE id = ?2', [payload, existingConcept[0].id])
  } else {
    await exec(
      `INSERT INTO concepts (id, document_id, section_id, parent_id, name, definition, level, importance, page_number, order_index, depth, cache_state)
       VALUES (?, ?, ?, NULL, ?, ?, 2, 0.9, ?, 0, 2, 'generated')`,
      [genId(), opts.documentId, opts.subtopicId, opts.subtopicTitle, payload, opts.pageNumber ?? null],
    )
  }

  return { explanation, keyPoints }
}
