import { clsx } from 'clsx'

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: React.ReactNode
  tone?: 'neutral' | 'green' | 'amber' | 'rose' | 'indigo' | 'sky' | 'ocean' | 'teal'
  className?: string
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-slate-100 text-slate-600 dark:bg-slate-700/60 dark:text-slate-300',
    green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    rose: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    indigo: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    sky: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
    ocean: 'bg-sky-500/12 text-sky-700 border border-sky-200/50 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    teal: 'bg-teal-500/12 text-teal-700 border border-teal-200/50 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30',
  }
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

export function Progress({ value, className }: { value: number; className?: string }) {
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-slate-800', className)}>
      <div
        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-teal-500 transition-all duration-300"
        style={{ width: `${Math.min(100, Math.max(0, value * 100))}%` }}
      />
    </div>
  )
}

export function ScoreBar({ value, className }: { value: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value * 100))
  const color = pct >= 70 ? 'bg-emerald-500' : pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700', className)}>
      <div className={clsx('h-full rounded-full transition-all duration-300', color)} style={{ width: `${pct}%` }} />
    </div>
  )
}