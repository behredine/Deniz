// Document outline (chapter/section tree) in the left drawer.

import { useEffect, useState } from 'react'
import type { DocumentSection } from '../../types'
import { queryAll } from '../../lib/db'
import { clsx } from 'clsx'
import { ChevronRight, BookMarked } from 'lucide-react'

export function Outline({
  documentId,
  currentSectionId,
  onNavigate,
}: {
  documentId: string
  currentSectionId: string | null
  onNavigate: (sectionId: string) => void
}) {
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())

  useEffect(() => {
    void (async () => {
      const rows = await queryAll<DocumentSection>(
        'SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index',
        [documentId],
      )
      setSections(rows)
    })()
  }, [documentId])

  if (sections.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-xs text-slate-400">
        <BookMarked size={18} className="opacity-50" />
        <span>No table of contents detected.</span>
      </div>
    )
  }

  const toggle = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const renderNode = (s: DocumentSection, depth: number) => {
    const children = sections.filter(
      (c) => (c.parent_id === s.id || c.parent_id === s.title) && c.id !== s.id,
    )
    const isCollapsed = collapsed.has(s.id)
    const active = s.id === currentSectionId

    return (
      <div key={s.id}>
        <button
          onClick={() => {
            onNavigate(s.id)
            if (children.length) toggle(s.id)
          }}
          className={clsx(
            'flex w-full items-center gap-1 rounded-md px-2 py-1.5 text-left text-[12.5px] transition-colors',
            active
              ? 'bg-sky-500/12 font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300 border-l-2 border-sky-500'
              : 'text-slate-600 hover:bg-sky-50/70 hover:text-sky-900 dark:text-slate-400 dark:hover:bg-slate-800',
          )}
          style={{ paddingLeft: 8 + depth * 12 }}
        >
          {children.length > 0 && (
            <ChevronRight
              size={11}
              className={clsx('shrink-0 text-slate-300 transition-transform', isCollapsed ? '' : 'rotate-90')}
            />
          )}
          <span className="truncate">{s.title}</span>
        </button>
        {!isCollapsed && children.map((c) => renderNode(c, depth + 1))}
      </div>
    )
  }

  const topLevel = sections.filter((s) => !s.parent_id || s.level <= 1 || s.depth <= 1)
  return <div className="space-y-0.5 overflow-y-auto p-2">{topLevel.map((s) => renderNode(s, 0))}</div>
}