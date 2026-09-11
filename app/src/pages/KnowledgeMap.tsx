// Knowledge map page (spec §9-10): interactive structural map of a book.
// Deterministic levels 0-2 come from document_sections; deeper concept
// levels are AI-extracted per section once and cached.

import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useAI } from '../stores/useAI'
import { queryAll, exec, genId } from '../lib/db'
import { retrieveContext } from '../lib/retrieval'
import { extractConcepts } from '../lib/ai'
import type { Concept, DocumentSection } from '../types'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import {
  Brain, ChevronRight, FolderOpen, Layers, Minus, Plus, Sparkles, ZoomIn, ZoomOut,
} from 'lucide-react'
import { clsx } from 'clsx'

type NodeKind = 'book' | 'chapter' | 'section' | 'concept'

interface TreeNode {
  key: string
  label: string
  kind: NodeKind
  depth: number
  page?: number
  sectionId?: string
  concept?: Concept
  children: TreeNode[]
}

export function KnowledgeMapPage({ documentId }: { documentId: string }) {
  const setRoute = useApp((s) => s.setRoute)
  const ai = useAI()
  const [sections, setSections] = useState<DocumentSection[]>([])
  const [concepts, setConcepts] = useState<Concept[]>([])
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['book']))
  const [zoom, setZoom] = useState(1)
  const [loadingKey, setLoadingKey] = useState<string | null>(null)
  const [docTitle, setDocTitle] = useState('')

  useEffect(() => {
    if (!documentId) return
    void (async () => {
      const [secs, cons, doc] = await Promise.all([
        queryAll<DocumentSection>('SELECT * FROM document_sections WHERE document_id = ?1 ORDER BY order_index', [documentId]),
        queryAll<Concept>('SELECT * FROM concepts WHERE document_id = ?1 ORDER BY depth, order_index', [documentId]),
        queryAll<{ title: string }>('SELECT title FROM documents WHERE id = ?1', [documentId]),
      ])
      setSections(secs)
      setConcepts(cons)
      setDocTitle(doc[0]?.title ?? 'Document')
    })()
  }, [documentId])

  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const ensureConceptsFor = async (sectionId: string) => {
    if (loadingKey) return
    if (concepts.some((c) => c.section_id === sectionId)) return
    if (!ai.activeProvider) return
    const section = sections.find((s) => s.id === sectionId)
    if (!section) return
    setLoadingKey(sectionId)
    try {
      const ctx = await retrieveContext({
        documentId,
        sectionId,
        query: section.title,
        maxChunks: 6,
      })
      const extracted = await extractConcepts(
        { document_id: documentId, section_title: section.title, chunks: ctx.chunks },
        { provider: ai.activeProvider, providerKind: ai.activeProvider.kind, strategy: 'balanced' },
      )
      if (extracted?.concepts) {
        for (const c of extracted.concepts) {
          await exec(
            `INSERT OR IGNORE INTO concepts (id, document_id, section_id, name, definition, level, importance, page_number, order_index, depth, cache_state)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
            [
              genId(),
              documentId,
              sectionId,
              c.name,
              c.definition ?? null,
              Math.min(5, Math.max(0, c.level)),
              Math.min(1, Math.max(0, c.importance)),
              c.level <= 2 ? section.start_page ?? null : null,
              999,
              c.level,
              'generated',
            ],
          )
        }
        const cons = await queryAll<Concept>(
          'SELECT * FROM concepts WHERE document_id = ?1 ORDER BY depth, order_index',
          [documentId],
        )
        setConcepts(cons)
      }
    } catch (e) {
      console.error('concept extraction failed', e)
    } finally {
      setLoadingKey(null)
    }
  }

  const tree = useMemo<TreeNode[]>(() => {
    if (sections.length === 0) {
      return [{ key: 'book', label: docTitle, kind: 'book', depth: 0, children: [] }]
    }
    // Hierarchy: parent links use titles (from parser). Build child maps.
    const byParent = new Map<string, DocumentSection[]>()
    const tops: DocumentSection[] = []
    for (const s of sections) {
      if (s.parent_id) {
        const list = byParent.get(s.parent_id) ?? []
        list.push(s)
        byParent.set(s.parent_id, list)
      } else {
        tops.push(s)
      }
    }
    const depthByTitle = new Map<string, number>()
    const build = (sec: DocumentSection, depth: number): TreeNode => {
      depthByTitle.set(sec.title, depth)
      const kids = (byParent.get(sec.title) ?? []).map((c) => build(c, depth + 1))
      const ownConcepts = concepts
        .filter((c) => c.section_id === sec.id)
        .map(
          (c): TreeNode => ({ key: c.id, label: c.name, kind: 'concept', depth: depth + 2, page: c.page_number, concept: c, children: [] }),
        )
      return {
        key: sec.id,
        label: sec.title,
        kind: sec.level <= 1 ? 'chapter' : 'section',
        depth,
        page: sec.start_page,
        sectionId: sec.id,
        children: [...kids, ...ownConcepts],
      }
    }
    const roots = tops.map((t) => build(t, 1))
    return [
      {
        key: 'book',
        label: docTitle,
        kind: 'book',
        depth: 0,
        children: roots,
      },
    ]
  }, [sections, concepts, docTitle])

  const visible = useMemo(() => {
    const out: TreeNode[] = []
    const walk = (n: TreeNode) => {
      out.push(n)
      if (expanded.has(n.key)) n.children.forEach(walk)
    }
    tree.forEach(walk)
    return out
  }, [tree, expanded])

  const goTo = (page?: number) => {
    if (page) {
      setRoute({ name: 'study', documentId })
      // The study page reads last_page from the doc; update it right away.
      void exec('UPDATE documents SET last_page = ?1 WHERE id = ?2', [page, documentId])
    }
  }

  return (
    <div className="flex h-full w-full flex-col">
      <PageHeader
        title="Knowledge Map"
        subtitle={docTitle}
        actions={
          <>
            <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.1).toFixed(2)))} aria-label="Zoom out">
              <ZoomOut size={15} />
            </Button>
            <span className="font-mono text-[11px] text-slate-400">{Math.round(zoom * 100)}%</span>
            <Button variant="ghost" size="icon" onClick={() => setZoom((z) => Math.min(2, +(z + 0.1).toFixed(2)))} aria-label="Zoom in">
              <ZoomIn size={15} />
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setRoute({ name: 'study', documentId })}>
              Return to document
            </Button>
          </>
        }
      />

      <div className="flex-1 overflow-auto px-6 pb-16">
        <div
          className="origin-top-left transition-transform duration-150"
          style={{ transform: `scale(${zoom})`, width: zoom < 1 ? `${100 / zoom}%` : 'auto', transformOrigin: 'top left' }}
        >
          {visible.map((n) => (
            <MapNode
              key={n.key}
              node={n}
              expanded={expanded.has(n.key)}
              onToggle={() => toggle(n.key)}
              onExpandConcepts={() => {
                void ensureConceptsFor(n.sectionId!)
                toggle(n.key)
              }}
              loading={loadingKey === n.sectionId}
              onJump={goTo}
            />
          ))}
        </div>
      </div>
    </div>
  )
}

function MapNode({
  node,
  expanded,
  onToggle,
  onExpandConcepts,
  loading,
  onJump,
}: {
  node: TreeNode
  expanded: boolean
  onToggle: () => void
  onExpandConcepts: () => void
  loading: boolean
  onJump: (page?: number) => void
}) {
  const hasChildren = node.children.length > 0
  const hasConcepts = node.kind === 'section' && node.children.some((c) => c.kind === 'concept')
  const isConcept = node.kind === 'concept'

  return (
    <div style={{ marginLeft: node.depth * 18 }}>
      <div
        className={clsx(
          'my-0.5 flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5',
          node.kind === 'book' && 'border-indigo-300/60 bg-indigo-500/10',
          node.kind === 'chapter' && 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60',
          node.kind === 'section' && 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50',
          isConcept && 'border-transparent hover:bg-indigo-500/5',
        )}
      >
        {(node.kind === 'book' || node.kind === 'chapter' || (node.kind === 'section' && (hasChildren || hasConcepts))) && (
          <button
            onClick={onToggle}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700"
            aria-label={expanded ? 'Collapse' : 'Expand'}
          >
            {expanded ? <Minus size={11} /> : <Plus size={11} />}
          </button>
        )}
        {node.kind === 'book' && <Brain size={14} className="shrink-0 text-indigo-500" />}
        {node.kind === 'chapter' && <FolderOpen size={13} className="shrink-0 text-indigo-400" />}
        {node.kind === 'section' && !hasConcepts && node.children.length === 0 && <Layers size={12} className="shrink-0 text-slate-300" />}
        {node.kind === 'section' && hasConcepts && <Layers size={12} className="shrink-0 text-fuchsia-400" />}
        {isConcept && <Sparkles size={11} className="shrink-0 text-fuchsia-400" />}

        <span
          className={clsx(
            'min-w-0 truncate',
            node.kind === 'book' && 'text-[15px] font-semibold text-indigo-600 dark:text-indigo-400',
            node.kind === 'chapter' && 'text-[13.5px] font-medium',
            node.kind === 'section' && 'text-[13px] text-slate-700 dark:text-slate-200',
            isConcept && 'text-[12.5px] text-slate-500 dark:text-slate-300',
          )}
        >
          {node.label}
        </span>

        {node.page !== undefined && (
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => onJump(node.page)} title="Open at this page">
            <ChevronRight size={13} />
            p.{node.page}
          </Button>
        )}

        {node.kind === 'section' && !hasConcepts && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-fuchsia-500"
            onClick={onExpandConcepts}
            disabled={loading}
            title="Extract concepts for this section"
          >
            <Sparkles size={12} />
            {loading ? 'Extracting…' : 'Concepts'}
          </Button>
        )}
        {hasConcepts && expanded && (
          <span className="ml-auto rounded-full bg-fuchsia-500/10 px-1.5 py-0.5 text-[10px] font-medium text-fuchsia-500">
            {node.children.filter((c) => c.kind === 'concept').length} concepts
          </span>
        )}
      </div>
    </div>
  )
}