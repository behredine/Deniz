import { useState, useEffect } from 'react'
import { useApp } from '../stores/useApp'
import { BrandIcon } from '../components/ui/BrandIcon'
import { Button } from '../components/ui/button'
import { Card, CardBody } from '../components/ui/card'
import { toast } from '../stores/useToast'
import {
  ArrowRight,
  ArrowLeft,
  BookOpen,
  Sparkles,
  ListChecks,
  NotebookPen,
  Mic2,
  Moon,
  Sun,
  Laptop,
} from 'lucide-react'

export function OnboardingPage() {
  const [step, setStep] = useState(1)
  const { setRoute, settings, setSettings } = useApp()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        handleFinish()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const handleFinish = () => {
    localStorage.setItem('firstRunCompleted', 'true')
    toast.success('Welcome to Deniz!', 'Your reading workspace is ready.')
    setRoute({ name: 'library' })
  }

  return (
    <div className="flex h-full w-full items-center justify-center p-6 bg-radial-[at_top] from-emerald-500/10 via-slate-50 to-slate-100 dark:from-emerald-500/5 dark:via-slate-950 dark:to-slate-900 overflow-y-auto">
      <div className="w-full max-w-2xl">
        <Card className="border border-slate-200/80 shadow-2xl backdrop-blur-xl dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 overflow-hidden">
          {/* Top Progress Bar */}
          <div className="flex h-1.5 w-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all duration-300"
              style={{ width: `${(step / 3) * 100}%` }}
            />
          </div>

          <CardBody className="p-8 sm:p-10">
            {/* Step 1: Welcome & Brand Philosophy */}
            {step === 1 && (
              <div className="flex flex-col items-center text-center space-y-6 animate-in fade-in-0 duration-200">
                <div className="relative p-3">
                  <div className="absolute inset-0 rounded-full bg-emerald-500/20 blur-xl" />
                  <BrandIcon variant="standalone" size={108} className="relative drop-shadow-xl" />
                </div>

                <div className="space-y-2">
                  <span className="text-xs font-bold tracking-widest uppercase text-emerald-600 dark:text-emerald-400">
                    Welcome to Deniz
                  </span>
                  <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                    Read Deeper. Learn Faster.
                  </h1>
                  <p className="max-w-md text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Deniz is an active reading and study workspace designed to turn complex textbooks, papers, and notes into lasting knowledge through focused reading, smart summaries, and retention quizzes.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 w-full pt-2">
                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-left dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                      Distraction-Free Reading
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Clean typography for your PDFs and books with zero interruptions.
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-left dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                      Smart Study Notes
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Turn chapters into clear revision guides with formulas and diagrams.
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 text-left dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="font-semibold text-xs text-slate-800 dark:text-slate-200">
                      Active Recall
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Interactive quizzes help you retain what you read for the long run.
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: The Core Workspace Tour */}
            {step === 2 && (
              <div className="space-y-6 animate-in fade-in-0 duration-200">
                <div className="text-center space-y-1">
                  <span className="text-xs font-bold tracking-widest uppercase text-emerald-600 dark:text-emerald-400">
                    Step 2 of 3
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    A Unified Learning Workspace
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Every tool works seamlessly together to reinforce memory and understanding.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Multi-Format Reader
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Clean typography for PDF, EPUB, DOCX, and TXT with distraction-free focus mode.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <NotebookPen size={18} />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        AI Learning Notebooks
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Beautiful study notes formatted like professional textbooks with KaTeX and diagrams.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <ListChecks size={18} />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Active Recall Quizzes
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Timed interval questions that test conceptual understanding, not just trivia.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-xl border border-slate-200/80 p-4 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Mic2 size={18} />
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Audio & Ambient Sound
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Background audio player with text-to-speech and binaural focus soundscapes.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Step 3: Preferences & Launch */}
            {step === 3 && (
              <div className="space-y-6 animate-in fade-in-0 duration-200">
                <div className="text-center space-y-1">
                  <span className="text-xs font-bold tracking-widest uppercase text-emerald-600 dark:text-emerald-400">
                    Step 3 of 3
                  </span>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    Personalize Your Workspace
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Select your preferred interface appearance and reading comfort.
                  </p>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Interface Theme
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: 'light', label: 'Light', icon: Sun },
                        { id: 'dark', label: 'Dark', icon: Moon },
                        { id: 'system', label: 'System', icon: Laptop },
                      ].map((t) => {
                        const Icon = t.icon
                        const isSelected = settings.theme === t.id
                        return (
                          <button
                            key={t.id}
                            onClick={() => void setSettings({ theme: t.id as any })}
                            className={`flex flex-col items-center justify-center gap-2 p-3 rounded-xl border text-xs font-medium transition-all ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30'
                                : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <Icon size={18} />
                            <span>{t.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      Reader Font Preference
                    </label>
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { id: 'system', label: 'System Sans', sample: 'Modern & Clean' },
                        { id: 'serif', label: 'Editorial Serif', sample: 'Book Classic' },
                        { id: 'mono', label: 'Monospace', sample: 'Technical Code' },
                      ].map((f) => {
                        const isSelected = settings.reader_font_family === f.id
                        return (
                          <button
                            key={f.id}
                            onClick={() => void setSettings({ reader_font_family: f.id as any })}
                            className={`flex flex-col text-left p-3 rounded-xl border transition-all ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-2 ring-emerald-500/30'
                                : 'border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600 text-slate-600 dark:text-slate-400'
                            }`}
                          >
                            <span className="text-xs font-semibold">{f.label}</span>
                            <span className="text-[10px] text-slate-400 mt-0.5">{f.sample}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation buttons */}
            <div className="flex items-center justify-between pt-8 border-t border-slate-100 dark:border-slate-800 mt-6">
              <div className="flex items-center gap-2">
                {step > 1 && (
                  <Button variant="ghost" size="sm" onClick={() => setStep(step - 1)}>
                    <ArrowLeft size={14} /> Back
                  </Button>
                )}
                <button
                  onClick={handleFinish}
                  className="px-2.5 py-1 text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                >
                  Skip Tour
                </button>
              </div>

              {step < 3 ? (
                <Button size="sm" onClick={() => setStep(step + 1)}>
                  Continue <ArrowRight size={14} />
                </Button>
              ) : (
                <Button size="sm" onClick={handleFinish}>
                  <Sparkles size={14} /> Launch Deniz Workspace
                </Button>
              )}
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
