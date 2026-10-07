import { useToast, type ToastItem, type ToastType } from '../../stores/useToast'
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'
import { clsx } from 'clsx'

const ICONS: Record<ToastType, typeof CheckCircle2> = {
  success: CheckCircle2,
  info: Info,
  warning: AlertTriangle,
  danger: AlertCircle,
}

const STYLES: Record<ToastType, { border: string; bg: string; iconColor: string; titleColor: string }> = {
  success: {
    border: 'border-emerald-200 dark:border-emerald-800/80',
    bg: 'bg-white/95 dark:bg-slate-900/95',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    titleColor: 'text-slate-900 dark:text-slate-100',
  },
  info: {
    border: 'border-sky-200 dark:border-sky-800/80',
    bg: 'bg-white/95 dark:bg-slate-900/95',
    iconColor: 'text-sky-600 dark:text-sky-400',
    titleColor: 'text-slate-900 dark:text-slate-100',
  },
  warning: {
    border: 'border-amber-200 dark:border-amber-800/80',
    bg: 'bg-white/95 dark:bg-slate-900/95',
    iconColor: 'text-amber-600 dark:text-amber-400',
    titleColor: 'text-slate-900 dark:text-slate-100',
  },
  danger: {
    border: 'border-rose-200 dark:border-rose-800/80',
    bg: 'bg-white/95 dark:bg-slate-900/95',
    iconColor: 'text-rose-600 dark:text-rose-400',
    titleColor: 'text-slate-900 dark:text-slate-100',
  },
}

export function ToastContainer() {
  const { toasts, removeToast } = useToast()

  if (toasts.length === 0) return null

  return (
    <div
      role="region"
      aria-label="Notifications"
      className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2.5 pointer-events-none"
    >
      {toasts.map((item) => (
        <ToastCard key={item.id} item={item} onDismiss={() => removeToast(item.id)} />
      ))}
    </div>
  )
}

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: () => void }) {
  const Icon = ICONS[item.type]
  const style = STYLES[item.type]

  return (
    <div
      role="status"
      className={clsx(
        'pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg backdrop-blur-md transition-all duration-200',
        style.border,
        style.bg,
      )}
    >
      <Icon className={clsx('mt-0.5 h-4.5 w-4.5 shrink-0', style.iconColor)} />
      <div className="flex-1 min-w-0 pr-1">
        <p className={clsx('text-[13px] font-semibold leading-snug', style.titleColor)}>
          {item.title}
        </p>
        {item.message && (
          <p className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400 leading-normal">
            {item.message}
          </p>
        )}
        {item.action && (
          <button
            onClick={() => {
              item.action?.onClick()
              onDismiss()
            }}
            className="mt-2 text-[12px] font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 underline underline-offset-2"
          >
            {item.action.label}
          </button>
        )}
      </div>
      <button
        onClick={onDismiss}
        title="Dismiss"
        className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
