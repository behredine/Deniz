// Service and persistence layer for Engineer Mode & Capstone Projects.
// Connects reading history, questions asked, and quiz weaknesses to hands-on software projects.

import type { EngineerProject, ProjectMilestone } from '../types'
import { exec, queryAll, queryOne, timestamp } from './db'

interface RawProjectRow {
  id: string
  document_id: string
  title: string
  tagline: string | null
  tech_stack: string
  difficulty: string
  user_level: string | null
  weak_concepts_targeted: string | null
  questions_addressed: string | null
  overview: string
  why_this_project: string | null
  architecture_diagram: string | null
  milestones_json: string
  status: string
  created_at: string
  updated_at: string
}

function parseProjectRow(row: RawProjectRow): EngineerProject {
  let tech_stack: string[] = []
  try {
    tech_stack = JSON.parse(row.tech_stack)
  } catch {
    tech_stack = row.tech_stack.split(',').map((s) => s.trim()).filter(Boolean)
  }

  let weak_concepts_targeted: string[] = []
  if (row.weak_concepts_targeted) {
    try {
      weak_concepts_targeted = JSON.parse(row.weak_concepts_targeted)
    } catch {
      weak_concepts_targeted = []
    }
  }

  let questions_addressed: string[] = []
  if (row.questions_addressed) {
    try {
      questions_addressed = JSON.parse(row.questions_addressed)
    } catch {
      questions_addressed = []
    }
  }

  let milestones: ProjectMilestone[] = []
  try {
    milestones = JSON.parse(row.milestones_json)
  } catch {
    milestones = []
  }

  return {
    id: row.id,
    document_id: row.document_id,
    title: row.title,
    tagline: row.tagline ?? '',
    tech_stack,
    difficulty: (row.difficulty as 'beginner' | 'intermediate' | 'advanced') || 'intermediate',
    user_level: row.user_level ?? 'Intermediate',
    weak_concepts_targeted,
    questions_addressed,
    overview: row.overview,
    why_this_project: row.why_this_project ?? '',
    architecture_diagram: row.architecture_diagram ?? undefined,
    milestones,
    status: (row.status as 'in_progress' | 'completed') || 'in_progress',
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function saveEngineerProject(project: EngineerProject): Promise<void> {
  const now = timestamp()
  const techStackJson = JSON.stringify(project.tech_stack)
  const weakConceptsJson = JSON.stringify(project.weak_concepts_targeted)
  const questionsJson = JSON.stringify(project.questions_addressed)
  const milestonesJson = JSON.stringify(project.milestones)

  await exec(
    `INSERT OR REPLACE INTO engineer_projects (
      id, document_id, title, tagline, tech_stack, difficulty, user_level,
      weak_concepts_targeted, questions_addressed, overview, why_this_project,
      architecture_diagram, milestones_json, status, created_at, updated_at
    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      project.id,
      project.document_id,
      project.title,
      project.tagline,
      techStackJson,
      project.difficulty,
      project.user_level,
      weakConceptsJson,
      questionsJson,
      project.overview,
      project.why_this_project,
      project.architecture_diagram ?? null,
      milestonesJson,
      project.status,
      project.created_at || now,
      now,
    ],
  )
}

export async function getEngineerProjects(documentId?: string): Promise<EngineerProject[]> {
  const query = documentId
    ? 'SELECT * FROM engineer_projects WHERE document_id = ?1 ORDER BY created_at DESC'
    : 'SELECT * FROM engineer_projects ORDER BY created_at DESC'
  const params = documentId ? [documentId] : []
  const rows = await queryAll<RawProjectRow>(query, params)
  return rows.map(parseProjectRow)
}

export async function getEngineerProject(id: string): Promise<EngineerProject | null> {
  const row = await queryOne<RawProjectRow>(
    'SELECT * FROM engineer_projects WHERE id = ?1',
    [id],
  )
  return row ? parseProjectRow(row) : null
}

export async function updateMilestoneStatus(
  projectId: string,
  milestoneId: string,
  completed: boolean,
): Promise<EngineerProject | null> {
  const project = await getEngineerProject(projectId)
  if (!project) return null

  const updatedMilestones = project.milestones.map((m) =>
    m.id === milestoneId ? { ...m, completed } : m,
  )
  const allCompleted = updatedMilestones.length > 0 && updatedMilestones.every((m) => m.completed)
  const nextStatus: 'in_progress' | 'completed' = allCompleted ? 'completed' : 'in_progress'

  const nextProject: EngineerProject = {
    ...project,
    milestones: updatedMilestones,
    status: nextStatus,
    updated_at: timestamp(),
  }

  await saveEngineerProject(nextProject)
  return nextProject
}

export async function deleteEngineerProject(id: string): Promise<void> {
  await exec('DELETE FROM engineer_projects WHERE id = ?1', [id])
}

export interface GatheredEngineerContext {
  document: {
    id: string
    title: string
    author?: string
    completion: number
    pages: number
  }
  askedQuestions: { question: string; created_at: string }[]
  weakConcepts: { name: string; confidence: number; times_missed: number }[]
  quizzesSummary: { title: string; score: number }[]
  keyExcerpts: string[]
  tableOfContents?: string[]
}

export async function gatherEngineerContext(documentId: string): Promise<GatheredEngineerContext | null> {
  const doc = await queryOne<{
    id: string
    title: string
    author: string | null
    completion: number
    pages: number
  }>('SELECT id, title, author, completion, pages FROM documents WHERE id = ?1', [documentId])

  if (!doc) return null

  // 1. Gather questions asked by user to the tutor
  // Checks BOTH the dedicated questions table and all user messages in AI tutor conversations for this book
  const questionMap = new Map<string, { question: string; created_at: string }>()

  try {
    const questionRows = await queryAll<{ user_text: string; created_at: string }>(
      'SELECT user_text, created_at FROM questions WHERE document_id = ?1 ORDER BY created_at DESC LIMIT 20',
      [documentId],
    )
    for (const r of questionRows) {
      const q = r.user_text?.trim()
      if (q && !questionMap.has(q)) {
        questionMap.set(q, { question: q, created_at: r.created_at })
      }
    }
  } catch (err) {
    console.warn('Notice querying questions table:', err)
  }

  try {
    const msgRows = await queryAll<{ content: string; created_at: string }>(
      `SELECT m.content, m.created_at
       FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE (c.document_id = ?1 OR c.title LIKE ?2) AND m.role = 'user'
       ORDER BY m.created_at DESC LIMIT 25`,
      [documentId, `%${doc.title}%`],
    )
    for (const r of msgRows) {
      const q = r.content?.trim()
      if (q && q.length > 3 && !questionMap.has(q)) {
        questionMap.set(q, { question: q, created_at: r.created_at })
      }
    }
  } catch (err) {
    console.warn('Notice querying messages table:', err)
  }

  // If no questions found for this specific book, check recent questions asked across any tutor chat
  if (questionMap.size === 0) {
    try {
      const globalMsgRows = await queryAll<{ content: string; created_at: string }>(
        `SELECT m.content, m.created_at
         FROM messages m
         WHERE m.role = 'user' AND length(m.content) > 10
         ORDER BY m.created_at DESC LIMIT 15`,
      )
      for (const r of globalMsgRows) {
        const q = r.content?.trim()
        if (q && !questionMap.has(q)) {
          questionMap.set(q, { question: q, created_at: r.created_at })
        }
      }
    } catch {}
  }
  const askedQuestions = Array.from(questionMap.values()).slice(0, 20)

  // 2. Gather quiz attempts across active recall checks and chapter quizzes
  const quizMap = new Map<string, { title: string; score: number }>()

  try {
    const quizRows = await queryAll<{
      title: string | null
      score: number
      completed_at: string
    }>(
      `SELECT COALESCE(q.title, 'Active Recall Assessment') AS title, qa.score, qa.completed_at
       FROM quiz_attempts qa
       LEFT JOIN quizzes q ON q.id = qa.quiz_id
       WHERE qa.document_id = ?1 OR q.document_id = ?1
       ORDER BY qa.completed_at DESC LIMIT 15`,
      [documentId],
    )
    for (const r of quizRows) {
      const t = r.title || 'Knowledge Assessment'
      if (!quizMap.has(t)) {
        quizMap.set(t, { title: t, score: r.score })
      }
    }
  } catch (err) {
    console.warn('Notice querying quiz attempts:', err)
  }

  // Fallback: if no document-specific quizzes found, check recent quiz attempts across all documents
  if (quizMap.size === 0) {
    try {
      const allQuizRows = await queryAll<{
        title: string | null
        score: number
      }>(
        `SELECT COALESCE(q.title, 'Active Recall Assessment') AS title, qa.score
         FROM quiz_attempts qa
         LEFT JOIN quizzes q ON q.id = qa.quiz_id
         ORDER BY qa.completed_at DESC LIMIT 10`,
      )
      for (const r of allQuizRows) {
        const t = r.title || 'Knowledge Assessment'
        if (!quizMap.has(t)) {
          quizMap.set(t, { title: t, score: r.score })
        }
      }
    } catch {}
  }
  const quizzesSummary = Array.from(quizMap.values()).slice(0, 10)

  // 3. Gather weak concepts from learner state + missed quiz questions
  const weakConceptMap = new Map<string, { name: string; confidence: number; times_missed: number }>()

  try {
    const conceptRows = await queryAll<{
      name: string
      confidence: number
      times_missed: number
    }>(
      `SELECT c.name, l.confidence, l.times_missed
       FROM learner_concept_state l
       JOIN concepts c ON c.id = l.concept_id
       WHERE c.document_id = ?1
       ORDER BY l.confidence ASC LIMIT 10`,
      [documentId],
    )
    for (const r of conceptRows) {
      weakConceptMap.set(r.name, {
        name: r.name,
        confidence: r.confidence,
        times_missed: r.times_missed,
      })
    }
  } catch {}

  // Mine missed questions from learning evidence (where user got answers wrong)
  try {
    const missedRows = await queryAll<{
      question: string | null
      explanation: string | null
    }>(
      `SELECT qq.question, qq.explanation
       FROM learning_evidence le
       LEFT JOIN quiz_questions qq ON qq.id = le.question_id
       WHERE (le.document_id = ?1 OR le.document_id IS NULL) AND le.value = 0
       ORDER BY le.created_at DESC LIMIT 10`,
      [documentId],
    )
    for (const r of missedRows) {
      const name = r.question?.trim() || r.explanation?.trim()
      if (name && !weakConceptMap.has(name)) {
        weakConceptMap.set(name, {
          name: name.length > 80 ? name.slice(0, 77) + '…' : name,
          confidence: 0.25,
          times_missed: 1,
        })
      }
    }
  } catch {}

  // Mine low-scoring quizzes if concept state is sparse
  if (weakConceptMap.size === 0) {
    try {
      const lowScoreQuizzes = await queryAll<{
        title: string | null
        score: number
      }>(
        `SELECT COALESCE(q.title, 'Active Recall') AS title, qa.score
         FROM quiz_attempts qa
         LEFT JOIN quizzes q ON q.id = qa.quiz_id
         WHERE (qa.document_id = ?1 OR q.document_id = ?1) AND qa.score < 0.75
         ORDER BY qa.score ASC LIMIT 5`,
        [documentId],
      )
      for (const q of lowScoreQuizzes) {
        const name = `${q.title} (Recall score: ${Math.round(q.score * 100)}%)`
        if (!weakConceptMap.has(name)) {
          weakConceptMap.set(name, {
            name,
            confidence: q.score,
            times_missed: 1,
          })
        }
      }
    } catch {}
  }
  const weakConcepts = Array.from(weakConceptMap.values()).slice(0, 10)

  // 4. Gather key excerpts, table of contents, and book pages
  const keyExcerpts: string[] = []
  const tableOfContents: string[] = []

  try {
    const sectionRows = await queryAll<{ title: string; level: number }>(
      'SELECT title, level FROM document_sections WHERE document_id = ?1 ORDER BY order_index ASC LIMIT 30',
      [documentId],
    )
    if (sectionRows.length > 0) {
      for (const s of sectionRows) {
        if (s.title?.trim()) tableOfContents.push(s.title.trim())
      }
      keyExcerpts.push('Book Table of Contents / Chapter Structure:\n' + tableOfContents.map((t) => `  * ${t}`).join('\n'))
    }
  } catch {}

  try {
    const chunkRows = await queryAll<{ text: string }>(
      'SELECT text FROM document_chunks WHERE document_id = ?1 ORDER BY chunk_index ASC LIMIT 14',
      [documentId],
    )
    for (const r of chunkRows) {
      if (r.text?.trim()) keyExcerpts.push(r.text.trim())
    }
  } catch {}

  // If text is still sparse, fetch directly from document_pages
  if (keyExcerpts.length < 5) {
    try {
      const pageRows = await queryAll<{ page_number: number; text: string }>(
        'SELECT page_number, text FROM document_pages WHERE document_id = ?1 AND LENGTH(text) > 40 ORDER BY page_number ASC LIMIT 8',
        [documentId],
      )
      for (const p of pageRows) {
        if (p.text?.trim()) {
          keyExcerpts.push(`Page ${p.page_number}: ${p.text.trim().slice(0, 600)}`)
        }
      }
    } catch {}
  }

  return {
    document: {
      id: doc.id,
      title: doc.title,
      author: doc.author ?? undefined,
      completion: doc.completion,
      pages: doc.pages,
    },
    askedQuestions,
    weakConcepts,
    quizzesSummary,
    keyExcerpts,
    tableOfContents: tableOfContents.length > 0 ? tableOfContents : undefined,
  }
}

export function exportProjectToMarkdown(project: EngineerProject, docTitle?: string): string {
  const lines: string[] = []
  lines.push(`# ${project.title}`)
  lines.push(`> ${project.tagline}\n`)

  if (docTitle) {
    lines.push(`*Synthesized by Deniz Engineer Mode based on **${docTitle}**.*\n`)
  }

  lines.push(`## 🛠️ Project Metadata`)
  lines.push(`- **Target Stack:** ${project.tech_stack.join(', ')}`)
  lines.push(`- **Difficulty:** ${project.difficulty.toUpperCase()} (Engineered for ${project.user_level})`)
  lines.push(`- **Status:** ${project.status === 'completed' ? '✅ Completed' : '🔄 In Progress'}\n`)

  if (project.weak_concepts_targeted.length > 0) {
    lines.push(`### 🎯 Targeted Learning Gaps & Weak Concepts`)
    lines.push(`This project directly forces hands-on implementation of concepts you struggled with in quizzes:`)
    for (const c of project.weak_concepts_targeted) {
      lines.push(`- [x] **${c}**`)
    }
    lines.push('')
  }

  if (project.questions_addressed.length > 0) {
    lines.push(`### 💬 Questions You Explored During Study`)
    for (const q of project.questions_addressed) {
      lines.push(`- *"${q}"*`)
    }
    lines.push('')
  }

  lines.push(`## 💡 Overview & Architecture`)
  lines.push(project.overview)
  lines.push('')

  if (project.why_this_project) {
    lines.push(`### Why This Project Matters`)
    lines.push(project.why_this_project)
    lines.push('')
  }

  if (project.architecture_diagram) {
    lines.push(`### System Component & Flow Diagram`)
    lines.push('```mermaid')
    lines.push(project.architecture_diagram.trim())
    lines.push('```\n')
  }

  lines.push(`## 🚀 Step-by-Step Milestones\n`)

  project.milestones.forEach((m, idx) => {
    lines.push(`### Milestone ${idx + 1}: ${m.title}`)
    lines.push(`**Concept Connection:** *${m.concept_connection}*\n`)
    lines.push(m.overview)
    lines.push('')

    if (m.step_by_step.length > 0) {
      lines.push(`#### Implementation Steps`)
      m.step_by_step.forEach((s, sIdx) => {
        lines.push(`${sIdx + 1}. ${s}`)
      })
      lines.push('')
    }

    if (m.starter_code) {
      const lang = m.starter_code_lang || 'typescript'
      const file = m.starter_code_filename ? ` (${m.starter_code_filename})` : ''
      lines.push(`#### Starter Boilerplate${file}`)
      lines.push('```' + lang)
      lines.push(m.starter_code)
      lines.push('```\n')
    }

    if (m.verification_steps.length > 0 || m.test_command) {
      lines.push(`#### Verification & Testing`)
      for (const v of m.verification_steps) {
        lines.push(`- [ ] ${v}`)
      }
      if (m.test_command) {
        lines.push(`\nRun verification:\n\`\`\`bash\n${m.test_command}\n\`\`\``)
      }
      lines.push('')
    }

    lines.push('---\n')
  })

  return lines.join('\n')
}

export function downloadProjectReadme(project: EngineerProject, docTitle?: string): void {
  const md = exportProjectToMarkdown(project, docTitle)
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const safeName = project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
  const a = document.createElement('a')
  a.href = url
  a.download = `${safeName || 'project'}-README.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
