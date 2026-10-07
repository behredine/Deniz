import { useState } from 'react'
import { PageHeader } from '../components/layout/AppShell'
import { Button } from '../components/ui/button'
import { Input, Textarea, Select } from '../components/ui/input'
import { Card, CardBody, CardHeader, CardTitle } from '../components/ui/card'
import { Badge, Progress, ScoreBar } from '../components/ui/badge'
import { toast } from '../stores/useToast'
import {
  Bell,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Info,
  Search,
  Sparkles,
  Bookmark,
  Trash2,
} from 'lucide-react'

export function ComponentShowcasePage() {
  // Interactive state demos
  const [inputValue, setInputValue] = useState('Learning Systems & Vector Databases')
  const [selectValue, setSelectValue] = useState('chapter')
  const [switchActive, setSwitchActive] = useState(true)
  const [checkboxA, setCheckboxA] = useState(true)
  const [checkboxB, setCheckboxB] = useState(false)
  const [sliderValue, setSliderValue] = useState(65)
  const [loadingBtn, setLoadingBtn] = useState(false)
  const [demoModalOpen, setDemoModalOpen] = useState(false)

  const simulateLoading = () => {
    setLoadingBtn(true)
    setTimeout(() => {
      setLoadingBtn(false)
      toast.success('Action Completed', 'Demonstration loading resolved successfully.')
    }, 1500)
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <PageHeader
        title="Component Library Showcase"
        subtitle="Tactile UI components, forms, elevation surfaces, and state variations"
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                toast.success('Design System Ready', 'All components comply with WCAG AA/AAA and Deniz brand tokens.')
              }}
            >
              <Sparkles size={13} />
              Validate System
            </Button>
          </div>
        }
      />

      <div className="max-w-6xl px-6 pb-24 space-y-10">
        {/* Section 1: Buttons in All States */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              1. Buttons & Action Triggers
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Primary brand action buttons feature a two-stop green gradient (#4ADE80 to #16A34A), 1px bottom bevel edge (#15803D), and top inset highlight.
            </p>
          </div>

          <Card>
            <CardBody className="p-6 space-y-6">
              {/* Variants */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Button Variants (Medium Size)
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="primary">
                    <Sparkles size={14} /> Primary (Brand)
                  </Button>
                  <Button variant="secondary">
                    <Bookmark size={14} /> Secondary (Slate)
                  </Button>
                  <Button variant="outline">
                    Outline Button
                  </Button>
                  <Button variant="ghost">
                    Ghost Button
                  </Button>
                  <Button variant="danger">
                    <Trash2 size={14} /> Danger Action
                  </Button>
                </div>
              </div>

              {/* Sizes */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Button Sizes
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <Button size="sm">Small (28px)</Button>
                  <Button size="md">Medium (36px)</Button>
                  <Button size="lg">Large (44px)</Button>
                  <Button size="icon" variant="secondary" title="Icon Only">
                    <Bell size={15} />
                  </Button>
                </div>
              </div>

              {/* State Matrices: Default, Disabled, Loading */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Interactive States (Default, Disabled, Loading)
                </h4>
                <div className="flex flex-wrap items-center gap-4">
                  <Button
                    variant="primary"
                    loading={loadingBtn}
                    onClick={simulateLoading}
                  >
                    {loadingBtn ? 'Processing...' : 'Click for Loading State'}
                  </Button>

                  <Button variant="primary" disabled>
                    Primary Disabled
                  </Button>

                  <Button variant="secondary" disabled>
                    Secondary Disabled
                  </Button>

                  <Button variant="danger" disabled>
                    Danger Disabled
                  </Button>
                </div>
              </div>
            </CardBody>
          </Card>
        </section>

        {/* Section 2: Form Inputs & Controls */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              2. Form Inputs, Selects & Toggles
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Inputs use clean slate borders with 2px emerald focus rings and clear error states.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle>Text Inputs & Search</CardTitle>
              </CardHeader>
              <CardBody className="space-y-4">
                {/* Standard Input */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Document Title (Default State)
                  </label>
                  <Input
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Enter title..."
                  />
                </div>

                {/* Search Input with Icon */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Search Input with Leading Icon
                  </label>
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      className="pl-9"
                      placeholder="Search concepts or notes..."
                    />
                  </div>
                </div>

                {/* Error State */}
                <div>
                  <label className="block text-xs font-medium text-rose-600 dark:text-rose-400 mb-1.5">
                    API Key (Error State)
                  </label>
                  <input
                    type="text"
                    defaultValue="invalid_gemini_key_123"
                    className="w-full rounded-lg border border-rose-300 bg-rose-50/30 px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-500/40 dark:border-rose-700 dark:bg-rose-950/20 dark:text-slate-100"
                  />
                  <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-500">
                    <AlertCircle size={12} />
                    Invalid authentication key. Please verify provider credentials.
                  </p>
                </div>

                {/* Disabled State */}
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">
                    Read-Only System Path (Disabled State)
                  </label>
                  <Input
                    disabled
                    value="C:\Users\Behrudin\Desktop\Deniz\library.db"
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Select, Textarea & Interactive Toggles</CardTitle>
              </CardHeader>
              <CardBody className="space-y-4">
                {/* Select Dropdown */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Quiz Generation Frequency
                  </label>
                  <Select
                    value={selectValue}
                    onChange={setSelectValue}
                    options={[
                      { value: 'page', label: 'Every 5 Pages' },
                      { value: 'chapter', label: 'End of Each Chapter' },
                      { value: 'custom', label: 'Timed Comprehension Check' },
                    ]}
                  />
                </div>

                {/* Textarea */}
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Learning Notes Prompt (Textarea)
                  </label>
                  <Textarea
                    placeholder="Provide specific notes prompt or focus area..."
                    defaultValue="Explain core vector similarity search mechanisms and indexing algorithms."
                  />
                </div>

                {/* Toggle Switch */}
                <div className="flex items-center justify-between pt-1">
                  <div>
                    <span className="text-xs font-medium text-slate-800 dark:text-slate-200 block">
                      Active Recall Comprehension Check
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Prompts periodic questions while reading
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={switchActive}
                    onClick={() => setSwitchActive(!switchActive)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      switchActive ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                        switchActive ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {/* Checkboxes */}
                <div className="flex items-center gap-6 pt-1">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={checkboxA}
                      onChange={(e) => setCheckboxA(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Autoplay Audio</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={checkboxB}
                      onChange={(e) => setCheckboxB(e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Offline Sync Only</span>
                  </label>
                </div>

                {/* Range Slider */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600 dark:text-slate-400">Reader Column Width</span>
                    <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      {sliderValue}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="40"
                    max="90"
                    value={sliderValue}
                    onChange={(e) => setSliderValue(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              </CardBody>
            </Card>
          </div>
        </section>

        {/* Section 3: Badges, Progress & Metrics */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              3. Badges, Tones & Progress Visualizations
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Semantic status pills and progress indicators with smooth transitions.
            </p>
          </div>

          <Card>
            <CardBody className="p-6 space-y-6">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Badge Semantic Tones
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <Badge tone="green">
                    <CheckCircle2 size={11} className="mr-0.5" /> Indexed & Ready
                  </Badge>
                  <Badge tone="neutral">EPUB Document</Badge>
                  <Badge tone="sky">AI Synthesized</Badge>
                  <Badge tone="amber">
                    <AlertTriangle size={11} className="mr-0.5" /> High Importance
                  </Badge>
                  <Badge tone="rose">
                    <AlertCircle size={11} className="mr-0.5" /> Failed Parse
                  </Badge>
                  <Badge tone="indigo">Vector Embedded</Badge>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                <div>
                  <div className="flex justify-between text-xs mb-1.5 font-medium">
                    <span className="text-slate-700 dark:text-slate-300">Reading Completion</span>
                    <span className="text-emerald-600 dark:text-emerald-400">78%</span>
                  </div>
                  <Progress value={0.78} />
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5 font-medium">
                    <span className="text-slate-700 dark:text-slate-300">Comprehension Mastery Score</span>
                    <span className="text-emerald-600 dark:text-emerald-400">92 / 100</span>
                  </div>
                  <ScoreBar value={0.92} />
                </div>
              </div>
            </CardBody>
          </Card>
        </section>

        {/* Section 4: Toast Trigger Playground */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              4. Real-Time Toast Notification System
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Interactive test buttons that dispatch live toasts to the bottom-right notification stack.
            </p>
          </div>

          <Card>
            <CardBody className="p-6 flex flex-wrap items-center gap-3">
              <Button
                variant="secondary"
                onClick={() =>
                  toast.success(
                    'Document Imported',
                    'Foundations of Machine Learning (PDF) has been processed and indexed into your local library.',
                  )
                }
              >
                <CheckCircle2 size={14} className="text-emerald-500" />
                Trigger Success Toast
              </Button>

              <Button
                variant="secondary"
                onClick={() =>
                  toast.info(
                    'Background Audio Sync',
                    'Speech synthesis track buffered for Chapter 3: Vector Spaces.',
                  )
                }
              >
                <Info size={14} className="text-sky-500" />
                Trigger Info Toast
              </Button>

              <Button
                variant="secondary"
                onClick={() =>
                  toast.warning(
                    'Low Storage Warning',
                    'Less than 500MB available on primary disk. Cache clearing recommended.',
                  )
                }
              >
                <AlertTriangle size={14} className="text-amber-500" />
                Trigger Warning Toast
              </Button>

              <Button
                variant="secondary"
                onClick={() =>
                  toast.danger(
                    'Network Offline',
                    'Could not connect to external AI provider. Switched to local offline cache.',
                  )
                }
              >
                <AlertCircle size={14} className="text-rose-500" />
                Trigger Danger Toast
              </Button>
            </CardBody>
          </Card>
        </section>

        {/* Section 5: Modal & Dialog Showcase */}
        <section className="space-y-4">
          <div>
            <h3 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              5. Modal Dialogs & Surface Elevation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Backdrop blurred dialog overlay with smooth fade-in and focused buttons.
            </p>
          </div>

          <Card>
            <CardBody className="p-6">
              <Button variant="secondary" onClick={() => setDemoModalOpen(true)}>
                Open Demo Dialog
              </Button>
            </CardBody>
          </Card>
        </section>
      </div>

      {/* Demo Modal Dialog */}
      {demoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-in fade-in-0 duration-150"
          onClick={() => setDemoModalOpen(false)}
        >
          <div
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 space-y-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 size={20} />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Confirm Database Re-indexing
              </h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                This will re-calculate chapter vectors and outline nodes for all documents in your library.
                Your reading progress and notes will remain intact.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-3 dark:border-slate-800 dark:bg-slate-900/60">
              <Button variant="ghost" size="sm" onClick={() => setDemoModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setDemoModalOpen(false)
                  toast.success('Re-indexing Started', 'Processing documents in background thread.')
                }}
              >
                Proceed
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
