// Persistent storage service for AI-generated and user study notes (spec §21, Note-Taking workflow).

import type { Note } from '../types'
import { exec, queryAll, queryOne, timestamp } from './db'

interface RawNoteRow {
  id: string
  document_id: string
  title: string
  content: string
  user_instruction: string | null
  selected_text: string | null
  page_number: number | null
  chapter_title: string | null
  tags: string | null
  order_index: number
  created_at: string
  updated_at: string
}

function parseNoteRow(row: RawNoteRow): Note {
  let tags: string[] | undefined
  if (row.tags) {
    try {
      tags = JSON.parse(row.tags) as string[]
    } catch {
      tags = row.tags.split(',').map((t) => t.trim()).filter(Boolean)
    }
  }
  return {
    id: row.id,
    document_id: row.document_id,
    title: row.title,
    content: row.content,
    user_instruction: row.user_instruction ?? undefined,
    selected_text: row.selected_text ?? undefined,
    page_number: row.page_number ?? undefined,
    chapter_title: row.chapter_title ?? undefined,
    tags,
    order_index: row.order_index,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export async function saveGeneratedNote(data: {
  id?: string
  documentId: string
  title: string
  content: string
  userInstruction?: string
  selectedText?: string
  pageNumber?: number
  chapterTitle?: string
  tags?: string[]
}): Promise<Note> {
  const id = data.id ?? crypto.randomUUID()
  const now = timestamp()

  // Find max order_index for this document to append at the end
  const maxRow = await queryOne<{ max_idx: number | null }>(
    'SELECT MAX(order_index) as max_idx FROM notes WHERE document_id = ?1',
    [data.documentId],
  )
  const nextOrderIndex = (maxRow?.max_idx ?? -1) + 1

  const tagsJson = data.tags && data.tags.length ? JSON.stringify(data.tags) : null

  await exec(
    `INSERT INTO notes (id, document_id, title, content, user_instruction, selected_text, page_number, chapter_title, tags, order_index, created_at, updated_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id,
      data.documentId,
      data.title.trim() || 'Untitled Note',
      data.content.trim(),
      data.userInstruction?.trim() ?? null,
      data.selectedText?.trim() ?? null,
      data.pageNumber ?? null,
      data.chapterTitle?.trim() ?? null,
      tagsJson,
      nextOrderIndex,
      now,
      now,
    ],
  )

  return {
    id,
    document_id: data.documentId,
    title: data.title.trim() || 'Untitled Note',
    content: data.content.trim(),
    user_instruction: data.userInstruction?.trim(),
    selected_text: data.selectedText?.trim(),
    page_number: data.pageNumber,
    chapter_title: data.chapterTitle?.trim(),
    tags: data.tags,
    order_index: nextOrderIndex,
    created_at: now,
    updated_at: now,
  }
}

export async function getNotesForDocument(documentId: string): Promise<Note[]> {
  const rows = await queryAll<RawNoteRow>(
    'SELECT * FROM notes WHERE document_id = ?1 ORDER BY order_index ASC, created_at ASC',
    [documentId],
  )
  return rows.map(parseNoteRow)
}

export async function updateNote(
  id: string,
  updates: Partial<Pick<Note, 'title' | 'content' | 'tags' | 'order_index'>>,
): Promise<void> {
  const now = timestamp()
  const sets: string[] = ['updated_at = ?']
  const params: unknown[] = [now]

  if (updates.title !== undefined) {
    sets.push('title = ?')
    params.push(updates.title.trim())
  }
  if (updates.content !== undefined) {
    sets.push('content = ?')
    params.push(updates.content.trim())
  }
  if (updates.tags !== undefined) {
    sets.push('tags = ?')
    params.push(updates.tags.length ? JSON.stringify(updates.tags) : null)
  }
  if (updates.order_index !== undefined) {
    sets.push('order_index = ?')
    params.push(updates.order_index)
  }

  params.push(id)
  await exec(`UPDATE notes SET ${sets.join(', ')} WHERE id = ?`, params)
}

export async function deleteNote(id: string): Promise<void> {
  await exec('DELETE FROM notes WHERE id = ?1', [id])
}

export async function reorderNotes(documentId: string, noteIds: string[]): Promise<void> {
  for (let i = 0; i < noteIds.length; i++) {
    await exec('UPDATE notes SET order_index = ?1 WHERE id = ?2 AND document_id = ?3', [
      i,
      noteIds[i],
      documentId,
    ])
  }
}
