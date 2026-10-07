// Library (spec §29): local documents, progress, import.

import { useEffect, useRef } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { importFiles } from '../lib/importer'
import { exec } from '../lib/db'
import { Card, CardBody } from '../components/ui/card'
import { Badge, Progress } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { PageHeader } from '../components/layout/AppShell'
import { formatBytes } from '../lib/platform'
import { BookOpen, FileType, Plus, Trash2, Upload } from 'lucide-react'

const FORMAT_ICONS: Record<string, string> = {
  pdf: 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
  epub: 'bg-violet-500/10 text-violet-600 dark:text-violet-400',
  docx: 'bg-sky-500/10 text-sky-600 dark:text-sky-400',
  pptx: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
  txt: 'bg-slate-500/10 text-slate-600 dark:text-slate-400',
}

export function LibraryPage() {
  const setRoute = useApp((s) => s.setRoute)
  const { documents, refresh } = useLibrary()
  const fileInput = useRef<HTMLInputElement>(null)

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

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Library"
        subtitle="Documents stored locally on your computer"
        actions={
          <>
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
            <Button onClick={() => fileInput.current?.click()}>
              <Plus size={14} /> Add document
            </Button>
          </>
        }
      />

      <div className="px-6 pb-12">
        <ImportTasks />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {documents.map((d) => (
            <Card key={d.id} className="group">
              <CardBody className="flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold uppercase ${FORMAT_ICONS[d.format]}`}
                  >
                    <FileType size={17} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{d.title}</div>
                    <div className="truncate text-[11px] text-slate-400">
                      {d.author || 'Unknown author'} · {formatBytes(d.file_size)}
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
                    {d.pages} pages · {d.word_count.toLocaleString()} words
                  </span>
                  <span>Last page {d.last_page}</span>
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
                    onClick={async () => {
                      await exec('DELETE FROM documents WHERE id = ?1', [d.id])
                      await refresh()
                    }}
                  >
                    <Trash2 size={13} />
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>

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
            <Button onClick={() => fileInput.current?.click()}>
              <Plus size={14} /> Choose files
            </Button>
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