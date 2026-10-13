// Library (spec §29): local documents, auto-detected computer PDFs, search, progress, import.

import { useEffect, useMemo, useRef, useState } from 'react'
import type { Document } from '../types'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { dismissDiscoveredPath, importFiles } from '../lib/importer'
import { exec } from '../lib/db'
import { Card, CardBody } from '../components/ui/card'
import { Badge, Progress } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatBytes } from '../lib/platform'
import { BookOpen, FileType, Folder, Plus, RefreshCw, Search, Trash2, Upload, X } from 'lucide-react'

const FORMAT_ICONS: Record<string, string> = {
  pdf: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  epub: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  docx: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  pptx: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  txt: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
}

function getDocumentFolder(doc: Document): string | null {
  if (doc.metadata_json) {
    try {
      const parsed = JSON.parse(doc.metadata_json) as { folder?: string }
      if (parsed.folder) return parsed.folder
    } catch {}
  }
  if (doc.file_path) {
    const parts = doc.file_path.replace(/\\/g, '/').split('/').filter(Boolean)
    if (parts.length >= 2) return parts[parts.length - 2]
  }
  return null
}

export function LibraryPage() {
  const setRoute = useApp((s) => s.setRoute)
  const { documents, scanning, refresh, rescan } = useLibrary()
  const fileInput = useRef<HTMLInputElement>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<string>('all')

  useEffect(() => {
    void refresh()
  }, [refresh])

  const onFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    try {
      await importFiles(files)
      await refresh()
    } catch (err) {
      console.error('Failed to import files:', err)
    }
  }

  const folders = useMemo(() => {
    const counts = new Map<string, number>()
    for (const d of documents) {
      const f = getDocumentFolder(d)
      if (f) counts.set(f, (counts.get(f) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name]) => name)
  }, [documents])

  const readingCount = useMemo(
    () => documents.filter((d) => Boolean(d.last_opened_at) || d.last_page > 1 || d.completion > 0).length,
    [documents],
  )

  const filteredDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return documents.filter((d) => {
      const folder = getDocumentFolder(d)
      if (activeFilter === 'reading') {
        if (!d.last_opened_at && d.last_page <= 1 && d.completion <= 0) return false
      } else if (activeFilter !== 'all') {
        if (folder !== activeFilter) return false
      }
      if (!q) return true
      const haystack = `${d.title} ${d.author ?? ''} ${folder ?? ''} ${d.file_path ?? ''}`.toLowerCase()
      return q.split(/\s+/).every((token) => haystack.includes(token))
    })
  }, [documents, searchQuery, activeFilter])

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Library"
        subtitle={
          scanning
            ? 'Scanning your computer for PDF documents…'
            : `${documents.length} ${documents.length === 1 ? 'document' : 'documents'} available on your computer`
        }
        actions={
          <div className="flex items-center gap-2">
            <input
              ref={fileInput}
              type="file"
              multiple
              accept=".pdf,.epub,.docx,.pptx,.txt"
              className="hidden"
              onChange={(e) => {
                const files = e.target.files
                e.target.value = ''
                void onFiles(files)
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void rescan(true)}
              disabled={scanning}
              title="Rescan computer for PDFs"
            >
              <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
              <span>{scanning ? 'Scanning…' : 'Rescan PC'}</span>
            </Button>
            <Button onClick={() => fileInput.current?.click()}>
              <Plus size={14} /> Add document
            </Button>
          </div>
        }
      />

      <div className="px-6 pb-12">
        <ImportTasks />

        {/* Search & Quick Filters */}
        {documents.length > 0 && (
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-md">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search books and PDFs on your computer…"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Clear search"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                  activeFilter === 'all'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                All ({documents.length})
              </button>
              {readingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveFilter('reading')}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    activeFilter === 'reading'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  Studying ({readingCount})
                </button>
              )}
              {folders.map((folder) => (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setActiveFilter(activeFilter === folder ? 'all' : folder)}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    activeFilter === folder
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <Folder size={11} />
                  <span>{folder}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredDocuments.map((d) => {
            const folder = getDocumentFolder(d)
            const hasStarted = Boolean(d.last_opened_at) || d.last_page > 1 || d.completion > 0
            return (
              <Card key={d.id} className="group transition-colors hover:border-emerald-500/40">
                <CardBody className="flex flex-col gap-3">
                  <div
                    className="flex cursor-pointer items-start gap-3"
                    onClick={() => setRoute({ name: 'study', documentId: d.id })}
                  >
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold uppercase ${FORMAT_ICONS[d.format] ?? FORMAT_ICONS.pdf}`}
                    >
                      <FileType size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                        {d.title}
                      </div>
                      <div className="flex items-center gap-1.5 truncate text-[11px] text-slate-400">
                        {folder ? (
                          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                            <Folder size={10} />
                            {folder}
                          </span>
                        ) : (
                          <span>{d.author || d.format.toUpperCase()}</span>
                        )}
                        <span>·</span>
                        <span>{formatBytes(d.file_size)}</span>
                      </div>
                    </div>
                    {d.status === 'failed' && <Badge tone="rose">Failed</Badge>}
                  </div>

                  <div className="flex items-center gap-2">
                    <Progress value={d.completion} className="flex-1" />
                    <span className="text-[11px] font-medium text-slate-400">
                      {Math.round(d.completion * 100)}%
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {d.pages > 0
                        ? `${d.pages} pages · ${d.word_count.toLocaleString()} words`
                        : `${d.format.toUpperCase()} · Ready to open`}
                    </span>
                    <span>{hasStarted ? `Page ${Math.max(1, d.last_page)}` : 'Not started'}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setRoute({ name: 'study', documentId: d.id })}>
                      <BookOpen size={13} />
                      {d.last_page > 1 ? 'Continue' : 'Open'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="ml-auto text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                      title="Remove from library"
                      onClick={async () => {
                        if (d.file_path) dismissDiscoveredPath(d.file_path)
                        await exec('DELETE FROM documents WHERE id = ?1', [d.id])
                        await refresh()
                      }}
                    >
                      <Trash2 size={13} />
                    </Button>
                  </div>
                </CardBody>
              </Card>
            )
          })}
        </div>

        {documents.length > 0 && filteredDocuments.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              No matching documents found for "{searchQuery}"
            </p>
            <p className="text-xs text-slate-400">
              Can't find the file you're looking for? You can add it manually from any folder.
            </p>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => { setSearchQuery(''); setActiveFilter('all') }}>
                Clear filter
              </Button>
              <Button size="sm" onClick={() => fileInput.current?.click()}>
                <Plus size={14} /> Add document manually
              </Button>
            </div>
          </div>
        )}

        {documents.length === 0 && (
          <div className="flex flex-col items-center gap-4 py-24 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500/15 to-emerald-700/15 text-3xl">
              <Upload size={26} className="text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-semibold">Add documents to start learning</h3>
              <p className="mt-1 max-w-sm text-[13px] text-slate-400">
                PDF, EPUB, DOCX, PPTX and TXT files are parsed locally. Your files never leave
                this computer.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => void rescan(true)} disabled={scanning}>
                <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} /> Scan computer for PDFs
              </Button>
              <Button onClick={() => fileInput.current?.click()}>
                <Plus size={14} /> Choose files
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function ImportTasks() {
  const tasks = useLibrary((s) => s.tasks)
  const list = Object.values(tasks).filter((t) => t.progress < 1 || t.error)
  if (list.length === 0) return null
  return (
    <div className="mb-5 space-y-2">
      {list.map((t) => (
        <Card key={t.id} className={t.error ? 'border-rose-300 dark:border-rose-900 bg-rose-50/20' : ''}>
          <CardBody className="flex items-center gap-3 py-3">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-200">{t.name}</div>
            {!t.error && (
              <Progress
                value={t.progress}
                className="w-40"
              />
            )}
            <div className={`text-[11px] ${t.error ? 'text-rose-500 font-medium' : 'text-slate-400'}`}>
              {t.error || t.stage}
            </div>
          </CardBody>
        </Card>
      ))}
    </div>
  )
}