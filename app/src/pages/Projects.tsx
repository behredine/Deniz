// Projects page (Engineer Mode & Capstone Projects).
// Analyzes reading history, asked questions, and quiz weaknesses to scaffold
// tailor-made hands-on coding projects with step-by-step milestones.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useApp } from '../stores/useApp'
import { useLibrary } from '../stores/useLibrary'
import { useReader } from '../stores/useReader'
import { useAI } from '../stores/useAI'
import { PageHeader } from '../components/layout/AppShell'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Button } from '../components/ui/button'
import { Badge, Progress } from '../components/ui/badge'
import { toast } from '../stores/useToast'
import { renderDiagramSvg } from '../lib/diagramRenderer'
import { generateEngineerProject } from '../lib/ai'
import {
  saveEngineerProject,
  getEngineerProjects,
  updateMilestoneStatus,
  deleteEngineerProject,
  gatherEngineerContext,
  downloadProjectReadme,
  exportProjectToMarkdown,
  type GatheredEngineerContext,
} from '../lib/engineerProject'
import type { EngineerProject, EngineerProjectScoping, ProjectMilestone } from '../types'
import {
  Terminal,
  Code2,
  CheckCircle2,
  Copy,
  Download,
  Sparkles,
  Flame,
  Layers,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  AlertCircle,
  Cpu,
  Boxes,
  Compass,
} from 'lucide-react'
import { clsx } from 'clsx'

const PRESET_STACKS = [
  { id: 'typescript', label: 'TypeScript / Node.js' },
  { id: 'rust', label: 'Rust / Tokio' },
  { id: 'python', label: 'Python / FastAPI' },
  { id: 'go', label: 'Go (Golang)' },
  { id: 'cpp', label: 'C++20' },
  { id: 'react', label: 'React / Fullstack' },
]

const DOMAIN_PRESETS = [
  'CLI Tool & Developer Utility',
  'Distributed Systems & Networking',
  'AI / LLM Agent & Embedding Pipeline',
  'High-Performance Storage Engine',
  'Web Microservice & API',
]

export function ProjectsPage({ documentId }: { documentId?: string }) {
  const { documents } = useLibrary()
  const readerDoc = useReader((s) => s.document)
  const settings = useApp((s) => s.settings)
  const setSettings = useApp((s) => s.setSettings)
  const setRoute = useApp((s) => s.setRoute)
  const setTutorPanel = useReader((s) => s.setPanel)
  const activeProvider = useAI((s) => s.activeProvider)

  // Document selection
  const [selectedDocId, setSelectedDocId] = useState<string>(() => {
    if (documentId && documents.some((d) => d.id === documentId)) return documentId
    if (readerDoc?.id && documents.some((d) => d.id === readerDoc.id)) return readerDoc.id
    return documents[0]?.id ?? ''
  })

  // Sync selected doc
  useEffect(() => {
    if (documentId && documents.some((d) => d.id === documentId)) {
      setSelectedDocId(documentId)
    } else if (!selectedDocId && documents.length > 0) {
      setSelectedDocId(readerDoc?.id || documents[0].id)
    }
  }, [documentId, documents, readerDoc?.id, selectedDocId])

  const activeDoc = useMemo(
    () => documents.find((d) => d.id === selectedDocId) ?? documents[0],
    [documents, selectedDocId],
  )

  // Learning telemetry context for selected doc
  const [telemetry, setTelemetry] = useState<GatheredEngineerContext | null>(null)

  // Projects list for current document
  const [projects, setProjects] = useState<EngineerProject[]>([])
  const [activeProject, setActiveProject] = useState<EngineerProject | null>(null)
  const [isScopingNew, setIsScopingNew] = useState(false)

  // Scoping interview state
  const [stackChoice, setStackChoice] = useState<string>(settings.engineer_default_stack || 'typescript')
  const [customStack, setCustomStack] = useState('')
  const [levelChoice, setLevelChoice] = useState<'beginner' | 'intermediate' | 'advanced'>(
    settings.engineer_level || 'intermediate',
  )
  const [scopeChoice, setScopeChoice] = useState<'weekend' | 'portfolio' | 'production'>('portfolio')
  const [domainChoice, setDomainChoice] = useState<string>(DOMAIN_PRESETS[0])
  const [customIdea, setCustomIdea] = useState('')
  const [generating, setGenerating] = useState(false)
  const [generationStep, setGenerationStep] = useState<string>('')

  // Expanded milestone accordions
  const [expandedMilestones, setExpandedMilestones] = useState<Record<string, boolean>>({})

  // Load telemetry & saved projects whenever selected document changes
  const loadDocData = useCallback(async (docId: string) => {
    if (!docId) return
    try {
      const [ctx, saved] = await Promise.all([
        gatherEngineerContext(docId),
        getEngineerProjects(docId),
      ])
      setTelemetry(ctx)
      setProjects(saved)
      if (saved.length > 0) {
        setActiveProject(saved[0])
        setIsScopingNew(false)
        // Expand first incomplete milestone by default
        const firstIncomplete = saved[0].milestones.find((m) => !m.completed) ?? saved[0].milestones[0]
        if (firstIncomplete) {
          setExpandedMilestones({ [firstIncomplete.id]: true })
        }
      } else {
        setActiveProject(null)
        setIsScopingNew(true)
      }
    } catch (err) {
      console.error('Failed to load engineer context:', err)
    }
  }, [])

  useEffect(() => {
    if (selectedDocId) {
      void loadDocData(selectedDocId)
    }
  }, [selectedDocId, loadDocData])

  const toggleEngineerMode = async () => {
    const next = !settings.engineer_mode
    await setSettings({ engineer_mode: next })
    toast.success(
      next ? 'Engineer Mode Activated' : 'Engineer Mode Deactivated',
      next
        ? 'Deniz will analyze your reading queries & quiz gaps to forge capstone projects.'
        : 'Standard reading mode restored.',
    )
  }

  // Handle generating a project
  const handleGenerateProject = async () => {
    if (!activeDoc || !activeProvider) {
      toast.warning('AI Provider Required', 'Please configure an AI provider in Settings first.')
      return
    }

    setGenerating(true)
    setGenerationStep('Analyzing document architecture and key mechanisms…')

    try {
      const scoping: EngineerProjectScoping = {
        tech_stack: stackChoice,
        custom_stack: customStack.trim() || undefined,
        experience_level: levelChoice,
        scope: scopeChoice,
        domain_interest: domainChoice,
        custom_idea: customIdea.trim() || undefined,
      }

      setGenerationStep('Mining your questions and quiz struggle areas…')

      const projectData = await generateEngineerProject(
        {
          documentTitle: activeDoc.title,
          author: activeDoc.author,
          completionPct: activeDoc.completion,
          scoping,
          askedQuestions: telemetry?.askedQuestions ?? [],
          weakConcepts: telemetry?.weakConcepts ?? [],
          quizzesSummary: telemetry?.quizzesSummary ?? [],
          keyExcerpts: telemetry?.keyExcerpts ?? [],
        },
        { provider: activeProvider, providerKind: activeProvider.kind, strategy: 'quality' },
      )

      if (!projectData) {
        throw new Error('Project generator returned no output.')
      }

      setGenerationStep('Finalizing implementation scaffold and starter code…')

      const newProject: EngineerProject = {
        id: crypto.randomUUID(),
        document_id: activeDoc.id,
        title: projectData.title,
        tagline: projectData.tagline,
        tech_stack: projectData.tech_stack,
        difficulty: projectData.difficulty,
        user_level: projectData.user_level,
        weak_concepts_targeted: projectData.weak_concepts_targeted,
        questions_addressed: projectData.questions_addressed,
        overview: projectData.overview,
        why_this_project: projectData.why_this_project,
        architecture_diagram: projectData.architecture_diagram,
        milestones: projectData.milestones.map((m, idx) => ({
          ...m,
          id: m.id || `m_${idx + 1}`,
          completed: false,
        })),
        status: 'in_progress',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }

      await saveEngineerProject(newProject)
      setProjects((prev) => [newProject, ...prev])
      setActiveProject(newProject)
      setIsScopingNew(false)

      // Expand first milestone
      if (newProject.milestones[0]) {
        setExpandedMilestones({ [newProject.milestones[0].id]: true })
      }

      toast.success('Capstone Project Scaffolded!', `"${newProject.title}" is ready for implementation.`)
    } catch (err) {
      console.error('Project generation error:', err)
      toast.danger('Generation Failed', err instanceof Error ? err.message : 'Please check your connection and retry.')
    } finally {
      setGenerating(false)
      setGenerationStep('')
    }
  }

  // Handle milestone checkbox toggle
  const handleToggleMilestone = async (milestoneId: string, currentVal: boolean) => {
    if (!activeProject) return
    const nextVal = !currentVal
    const updated = await updateMilestoneStatus(activeProject.id, milestoneId, nextVal)
    if (updated) {
      setActiveProject(updated)
      setProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
      if (nextVal) {
        toast.success('Milestone Checked Off!', 'Great progress. Keep the momentum going!')
      }
    }
  }

  // Copy code to clipboard
  const handleCopyCode = async (code: string, label = 'Code') => {
    try {
      await navigator.clipboard.writeText(code)
      toast.success(`${label} Copied`, 'Paste it into your project workspace.')
    } catch {
      toast.danger('Failed to copy', 'Please copy manually.')
    }
  }

  // Copy full blueprint markdown
  const handleCopyMarkdown = async () => {
    if (!activeProject) return
    const md = exportProjectToMarkdown(activeProject, activeDoc?.title)
    await handleCopyCode(md, 'Project README.md')
  }

  // Download README.md
  const handleDownloadReadme = () => {
    if (!activeProject) return
    downloadProjectReadme(activeProject, activeDoc?.title)
    toast.success('README.md Downloaded', 'Drop it directly into your git repository.')
  }

  // Ask Deniz about a milestone
  const handleAskAboutMilestone = (m: ProjectMilestone) => {
    if (!activeDoc) return
    setRoute({ name: 'study', documentId: activeDoc.id })
    setTutorPanel(true)
    toast.info('Ask Deniz', `Discussing ${m.title} in the AI Tutor.`)
  }

  // Delete project
  const handleDeleteProject = async (id: string) => {
    await deleteEngineerProject(id)
    const remaining = projects.filter((p) => p.id !== id)
    setProjects(remaining)
    setActiveProject(remaining[0] ?? null)
    if (remaining.length === 0) setIsScopingNew(true)
    toast.info('Project Deleted')
  }

  const completedMilestones = activeProject?.milestones.filter((m) => m.completed).length ?? 0
  const totalMilestones = activeProject?.milestones.length ?? 0
  const progressPct = totalMilestones > 0 ? completedMilestones / totalMilestones : 0

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Engineer Mode"
        subtitle="Learn by building — convert theory into working software capstone projects"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={toggleEngineerMode}
              className={clsx(
                'flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold border transition-all',
                settings.engineer_mode
                  ? 'bg-emerald-500/10 text-emerald-800 border-emerald-500/30 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
              )}
            >
              <Terminal size={13} className={settings.engineer_mode ? 'text-emerald-500' : ''} />
              <span>{settings.engineer_mode ? 'Engineer Mode: On' : 'Engineer Mode: Off'}</span>
            </button>

            {documents.length > 1 && (
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 shadow-2xs"
              >
                {documents.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        }
      />

      <div className="space-y-6 px-6 pb-16 pt-2">
        {/* Document Context & Telemetry Banner */}
        {activeDoc && (
          <div className="rounded-xl border border-slate-200/80 bg-white/70 p-4 shadow-2xs dark:border-slate-800 dark:bg-slate-900/60 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                  <Cpu size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{activeDoc.title}</h3>
                    <Badge tone="ocean">{activeDoc.format.toUpperCase()}</Badge>
                  </div>
                  <p className="text-xs text-slate-400">
                    {activeDoc.author ? `By ${activeDoc.author} · ` : ''}
                    {Math.round(activeDoc.completion * 100)}% read
                  </p>
                </div>
              </div>

              {/* Telemetry pill badges */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <MessageSquare size={12} className="text-blue-500" />
                  <span>{telemetry?.askedQuestions.length ?? 0} Questions Asked</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  <AlertCircle size={12} className="text-amber-500" />
                  <span>{telemetry?.weakConcepts.length ?? 0} Weak Points Identified</span>
                </div>
                {projects.length > 0 && !isScopingNew && (
                  <Button
                    variant="secondary"
                    size="sm"
                    className="gap-1 text-xs"
                    onClick={() => setIsScopingNew(true)}
                  >
                    <Sparkles size={12} /> Design Another Project
                  </Button>
                )}
              </div>
            </div>

            {/* Telemetry summary: Questions Asked, Quizzes Taken, and Concepts Targeted */}
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <MessageSquare size={13} className="text-sky-500" />
                  <span>Tutor Questions ({telemetry?.askedQuestions?.length ?? 0}):</span>
                </span>
                {telemetry?.askedQuestions && telemetry.askedQuestions.length > 0 ? (
                  telemetry.askedQuestions.slice(0, 3).map((q, i) => (
                    <span
                      key={i}
                      title={q.question}
                      className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[11px] font-medium text-sky-800 dark:text-sky-300 border border-sky-500/20 max-w-[240px] truncate"
                    >
                      "{q.question}"
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 italic">No specific tutor queries yet (book architecture used as primary source)</span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-500" />
                  <span>Quizzes ({telemetry?.quizzesSummary?.length ?? 0}):</span>
                </span>
                {telemetry?.quizzesSummary && telemetry.quizzesSummary.length > 0 ? (
                  telemetry.quizzesSummary.slice(0, 3).map((qz, i) => (
                    <span
                      key={i}
                      className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-300 border border-emerald-500/20"
                    >
                      {qz.title} ({Math.round(qz.score * 100)}%)
                    </span>
                  ))
                ) : (
                  <span className="text-slate-400 italic">No quizzes recorded yet (adaptive synthesis active)</span>
                )}
              </div>

              {telemetry?.weakConcepts && telemetry.weakConcepts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Flame size={13} className="text-amber-500" />
                    <span>Gaps Targeted:</span>
                  </span>
                  {telemetry.weakConcepts.slice(0, 5).map((c) => (
                    <span
                      key={c.name}
                      className="rounded-md bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300 border border-amber-500/20"
                    >
                      {c.name}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Scoping Interview View (When creating a new project) ─────── */}
        {isScopingNew || !activeProject ? (
          <Card className="border-emerald-500/30 shadow-md">
            <CardHeader className="border-b border-slate-100 dark:border-slate-800/80 pb-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <Boxes size={18} />
                  </div>
                  <div>
                    <CardTitle className="text-base">Capstone Project Intake Calibration</CardTitle>
                    <p className="text-xs text-slate-400">
                      Answer 4 quick questions so Deniz can forge a project matching your stack, skill level, and weak spots.
                    </p>
                  </div>
                </div>
                {projects.length > 0 && (
                  <Button variant="ghost" size="sm" onClick={() => setIsScopingNew(false)}>
                    Cancel
                  </Button>
                )}
              </div>
            </CardHeader>

            <CardBody className="space-y-6 pt-5">
              {/* Telemetry connection banner */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-900/60 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Sparkles size={13} className="text-emerald-600 dark:text-emerald-400" />
                    Project Inputs & Learning Evidence
                  </span>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    Book: {activeDoc.title}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-slate-200/60 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-800/80">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <MessageSquare size={12} className="text-sky-500" />
                      <span>Tutor Questions Tracked ({telemetry?.askedQuestions?.length ?? 0})</span>
                    </div>
                    {telemetry?.askedQuestions && telemetry.askedQuestions.length > 0 ? (
                      <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                        "{telemetry.askedQuestions[0].question}"
                        {telemetry.askedQuestions.length > 1 && ` (+${telemetry.askedQuestions.length - 1} more)`}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-400 italic">
                        Ready. Book architecture used as primary source.
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg border border-slate-200/60 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-800/80">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <CheckCircle2 size={12} className="text-emerald-500" />
                      <span>Quizzes & Recall Mastery ({telemetry?.quizzesSummary?.length ?? 0})</span>
                    </div>
                    {telemetry?.quizzesSummary && telemetry.quizzesSummary.length > 0 ? (
                      <p className="mt-1 text-[11px] text-slate-700 dark:text-slate-300 line-clamp-2">
                        {telemetry.quizzesSummary[0].title} ({Math.round(telemetry.quizzesSummary[0].score * 100)}%)
                        {telemetry.quizzesSummary.length > 1 && ` (+${telemetry.quizzesSummary.length - 1} more)`}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-400 italic">
                        Book chapters and system contracts form the core base.
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Question 1: Tech Stack */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  1. Which Tech Stack or Language Do You Want to Build In?
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {PRESET_STACKS.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => {
                        setStackChoice(s.label)
                        setCustomStack('')
                      }}
                      className={clsx(
                        'flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-medium transition-all',
                        stackChoice === s.label && !customStack
                          ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 font-semibold shadow-2xs dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600',
                      )}
                    >
                      <Code2 size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{s.label}</span>
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  placeholder="Or enter custom stack (e.g. Elixir / Phoenix, Zig, Swift, C# .NET)..."
                  value={customStack}
                  onChange={(e) => {
                    setCustomStack(e.target.value)
                    if (e.target.value) setStackChoice(e.target.value)
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-emerald-500"
                />
              </div>

              {/* Question 2: Experience Level */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  2. What is Your Implementation Level?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'beginner', title: 'Beginner / Explorer', desc: 'Detailed scaffolding, core patterns, extra boilerplate' },
                    { id: 'intermediate', title: 'Intermediate / Builder', desc: 'Standard production architecture, idiomatic contracts' },
                    { id: 'advanced', title: 'Senior / Hardcore', desc: 'High concurrency, benchmarks, edge cases, minimal handholding' },
                  ].map((lvl) => (
                    <button
                      key={lvl.id}
                      onClick={() => setLevelChoice(lvl.id as 'beginner' | 'intermediate' | 'advanced')}
                      className={clsx(
                        'flex flex-col gap-1 rounded-xl border p-3 text-left text-xs transition-all',
                        levelChoice === lvl.id
                          ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 font-medium shadow-2xs dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                      )}
                    >
                      <span className="font-bold">{lvl.title}</span>
                      <span className="text-[11px] text-slate-400">{lvl.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Question 3: Project Scope */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  3. What Scope Fits Your Schedule?
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'weekend', title: '⏱️ Weekend Hack', sub: '~3 to 5 hours', desc: 'Focused on the single core mechanism without fluff' },
                    { id: 'portfolio', title: '🛠️ Portfolio Project', sub: '~1 to 2 weeks', desc: 'Modular CLI tool or microservice with unit tests' },
                    { id: 'production', title: '🚀 Production System', sub: '~3 to 4 weeks', desc: 'Concurrency, telemetry, persistence & benchmark suite' },
                  ].map((sc) => (
                    <button
                      key={sc.id}
                      onClick={() => setScopeChoice(sc.id as 'weekend' | 'portfolio' | 'production')}
                      className={clsx(
                        'flex flex-col gap-1 rounded-xl border p-3 text-left text-xs transition-all',
                        scopeChoice === sc.id
                          ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 font-medium shadow-2xs dark:bg-emerald-500/15 dark:text-emerald-200'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold">{sc.title}</span>
                        <span className="text-[10px] font-semibold opacity-70">{sc.sub}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">{sc.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Question 4: Domain & Custom Idea */}
              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  4. Domain Focus & Your Custom Vision
                </label>
                <div className="flex flex-wrap gap-2">
                  {DOMAIN_PRESETS.map((d) => (
                    <button
                      key={d}
                      onClick={() => setDomainChoice(d)}
                      className={clsx(
                        'rounded-full px-3 py-1 text-xs font-medium border transition-all',
                        domainChoice === d
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800',
                      )}
                    >
                      {d}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  placeholder="Optional: Any specific vision or project angle? (e.g. 'I want to build an LSM-tree database engine in Rust with WAL recovery' or 'A local RAG vector search tool')..."
                  value={customIdea}
                  onChange={(e) => setCustomIdea(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-emerald-500 resize-none"
                />
              </div>

              {/* Generation CTA */}
              <div className="pt-2">
                <Button
                  onClick={handleGenerateProject}
                  disabled={generating}
                  className="w-full h-11 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md gap-2"
                >
                  <Sparkles size={16} />
                  <span>{generating ? 'Architecting Your Project Blueprint…' : 'Forge My Tailored Capstone Project'}</span>
                </Button>

                {generating && (
                  <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-center space-y-1">
                    <p className="text-xs font-medium text-emerald-800 dark:text-emerald-300 animate-pulse">
                      {generationStep}
                    </p>
                    <p className="text-[11px] text-slate-400">Synthesizing zero-to-hero scaffolding with starter boilerplate…</p>
                  </div>
                )}
              </div>
            </CardBody>
          </Card>
        ) : null}

        {/* ── Active Project View (The Full Interactive Blueprint) ────── */}
        {activeProject && !isScopingNew && (
          <div className="space-y-6">
            {/* Project Hero Header Card */}
            <Card className="border-slate-200/90 shadow-sm overflow-hidden">
              <div className="bg-gradient-to-r from-emerald-500/10 via-sky-500/5 to-transparent p-6 border-b border-slate-100 dark:border-slate-800">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={activeProject.status === 'completed' ? 'green' : 'amber'}>
                        {activeProject.status === 'completed' ? '✅ Completed' : '🔄 In Progress'}
                      </Badge>
                      <Badge tone="ocean">{activeProject.difficulty.toUpperCase()}</Badge>
                      <span className="text-xs text-slate-400">Engineered for {activeProject.user_level}</span>
                    </div>
                    <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {activeProject.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                      {activeProject.tagline}
                    </p>
                  </div>

                  {/* Actions toolbar */}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={handleDownloadReadme} className="gap-1.5 text-xs">
                      <Download size={13} /> Export README.md
                    </Button>
                    <Button variant="secondary" size="sm" onClick={handleCopyMarkdown} className="gap-1.5 text-xs">
                      <Copy size={13} /> Copy Markdown
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteProject(activeProject.id)}
                      className="text-xs text-rose-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20"
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                {/* Tech stack tags */}
                <div className="mt-4 flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-200/50 dark:border-slate-800/50">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Stack:</span>
                  {activeProject.tech_stack.map((t) => (
                    <span
                      key={t}
                      className="rounded-md bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 px-2 py-0.5 text-[11px] font-mono font-medium shadow-2xs"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <CardBody className="space-y-4 pt-4">
                {/* Why this project matters */}
                {activeProject.why_this_project && (
                  <div className="rounded-xl border border-sky-200/70 bg-sky-50/60 p-3.5 text-xs text-sky-950 dark:border-sky-900/50 dark:bg-sky-950/20 dark:text-sky-200">
                    <div className="flex items-center gap-1.5 font-bold mb-1">
                      <Compass size={14} className="text-sky-600 dark:text-sky-400" />
                      <span>Why This Project Accelerates Your Mastery</span>
                    </div>
                    <p className="leading-relaxed">{activeProject.why_this_project}</p>
                  </div>
                )}

                {/* Overview */}
                <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <p>{activeProject.overview}</p>
                </div>

                {/* Weak concepts targeted */}
                {activeProject.weak_concepts_targeted.length > 0 && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
                    <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300 mb-1.5">
                      <Flame size={14} className="text-amber-600" />
                      <span>Curing Your Identified Knowledge Gaps</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-400 mb-2">
                      This project deliberately forces you to implement concepts you struggled with in quizzes:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeProject.weak_concepts_targeted.map((c) => (
                        <span
                          key={c}
                          className="rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 border border-amber-500/20"
                        >
                          🎯 {c}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Architecture Diagram */}
                {activeProject.architecture_diagram && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      <Layers size={14} className="text-emerald-500" />
                      <span>System Architecture & Component Flow</span>
                    </div>
                    <div
                      className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/40 flex justify-center"
                      dangerouslySetInnerHTML={{
                        __html: renderDiagramSvg(activeProject.architecture_diagram, { maxHeight: 300 }),
                      }}
                    />
                  </div>
                )}
              </CardBody>
            </Card>

            {/* ── Milestones Tracker Section ───────────────────────────── */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Zero-to-Hero Milestones
                  </h3>
                  <Badge tone={progressPct === 1 ? 'green' : 'neutral'}>
                    {completedMilestones} of {totalMilestones} Completed ({Math.round(progressPct * 100)}%)
                  </Badge>
                </div>
                <span className="text-xs text-slate-400">Step-by-step guidance to avoid blank-canvas paralysis</span>
              </div>

              <Progress value={progressPct} className="h-2" />

              {/* Milestones List */}
              <div className="space-y-3 pt-1">
                {activeProject.milestones.map((m, idx) => {
                  const isExpanded = !!expandedMilestones[m.id]
                  return (
                    <Card
                      key={m.id}
                      className={clsx(
                        'transition-all duration-200',
                        m.completed
                          ? 'border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10'
                          : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                      )}
                    >
                      {/* Milestone Header */}
                      <div
                        className="flex items-center justify-between gap-3 p-4 cursor-pointer select-none"
                        onClick={() =>
                          setExpandedMilestones((prev) => ({
                            ...prev,
                            [m.id]: !prev[m.id],
                          }))
                        }
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              void handleToggleMilestone(m.id, m.completed)
                            }}
                            className={clsx(
                              'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                              m.completed
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 hover:border-emerald-500 dark:border-slate-600',
                            )}
                          >
                            {m.completed && <CheckCircle2 size={14} />}
                          </button>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                                Milestone {idx + 1}
                              </span>
                              <span className="text-xs text-slate-400">·</span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 italic">
                                Concept: {m.concept_connection}
                              </span>
                            </div>
                            <h4
                              className={clsx(
                                'text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100',
                                m.completed && 'line-through text-slate-400 dark:text-slate-500',
                              )}
                            >
                              {m.title}
                            </h4>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                          >
                            {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                          </button>
                        </div>
                      </div>

                      {/* Milestone Expanded Body */}
                      {isExpanded && (
                        <div className="border-t border-slate-100 dark:border-slate-800 p-4 space-y-4 text-xs">
                          {/* Overview */}
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                            {m.overview}
                          </p>

                          {/* Step by step instructions */}
                          {m.step_by_step.length > 0 && (
                            <div className="space-y-1.5">
                              <span className="font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400">
                                Implementation Checklist
                              </span>
                              <ol className="space-y-1 pl-4 list-decimal text-slate-700 dark:text-slate-300">
                                {m.step_by_step.map((step, sIdx) => (
                                  <li key={sIdx} className="leading-relaxed">
                                    {step}
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}

                          {/* Starter code boilerplate */}
                          {m.starter_code && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                                  {m.starter_code_filename || 'Starter Boilerplate'}
                                </span>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleCopyCode(m.starter_code!, 'Starter code')}
                                  className="h-6 gap-1 px-2 text-[11px]"
                                >
                                  <Copy size={11} /> Copy Code
                                </Button>
                              </div>
                              <pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] text-slate-200 leading-relaxed border border-slate-800">
                                <code>{m.starter_code}</code>
                              </pre>
                            </div>
                          )}

                          {/* Verification and testing */}
                          {(m.verification_steps.length > 0 || m.test_command) && (
                            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40 space-y-2">
                              <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300 flex items-center gap-1">
                                <CheckCircle2 size={12} className="text-emerald-500" /> Verification & Testing
                              </span>
                              {m.verification_steps.length > 0 && (
                                <ul className="list-disc pl-4 space-y-0.5 text-slate-600 dark:text-slate-400 text-[11.5px]">
                                  {m.verification_steps.map((v, vIdx) => (
                                    <li key={vIdx}>{v}</li>
                                  ))}
                                </ul>
                              )}
                              {m.test_command && (
                                <div className="flex items-center justify-between rounded bg-slate-900 text-emerald-400 font-mono text-[11px] px-2.5 py-1.5">
                                  <span>{m.test_command}</span>
                                  <button
                                    onClick={() => handleCopyCode(m.test_command!, 'Test command')}
                                    className="text-slate-400 hover:text-white"
                                    title="Copy command"
                                  >
                                    <Copy size={11} />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Action footer for milestone */}
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleAskAboutMilestone(m)}
                              className="gap-1.5 text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400"
                            >
                              <HelpCircle size={13} /> Stuck? Ask Deniz About This Step
                            </Button>

                            <Button
                              variant={m.completed ? 'secondary' : 'primary'}
                              size="sm"
                              onClick={() => void handleToggleMilestone(m.id, m.completed)}
                              className="text-xs"
                            >
                              {m.completed ? 'Mark Incomplete' : 'Complete Milestone ✓'}
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  )
                })}
              </div>
            </div>

            {/* Past projects switchers */}
            {projects.length > 1 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  Other Projects for this Document ({projects.length})
                </span>
                <div className="flex flex-wrap gap-2">
                  {projects.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        setActiveProject(p)
                        setIsScopingNew(false)
                      }}
                      className={clsx(
                        'rounded-lg px-3 py-1.5 text-xs font-medium border text-left transition-all',
                        p.id === activeProject.id
                          ? 'border-emerald-500 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-semibold'
                          : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 text-slate-700 dark:text-slate-300',
                      )}
                    >
                      {p.title} ({p.milestones.filter((m) => m.completed).length}/{p.milestones.length})
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
