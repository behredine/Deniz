import { Slot } from '@radix-ui/react-slot'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { clsx } from 'clsx'
import { Loader2 } from 'lucide-react'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  asChild?: boolean
  loading?: boolean
}

const variants: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-b from-[#4ADE80] to-[#16A34A] text-white border border-[#15803D] ' +
    'shadow-[0_1px_2px_rgba(22,163,74,0.28)] shadow-inner ' +
    'hover:from-[#5eee97] hover:to-[#15803D] active:from-[#16A34A] active:to-[#14532D] ' +
    'focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-1 ' +
    'dark:from-[#22C55E] dark:to-[#15803D] dark:border-[#14532D]',
  secondary:
    'bg-slate-100 text-slate-800 border border-slate-200/90 hover:bg-slate-200/90 active:bg-slate-300/80 ' +
    'dark:bg-slate-800/80 dark:text-slate-100 dark:border-slate-700/80 dark:hover:bg-slate-700 dark:active:bg-slate-650 ' +
    'focus-visible:ring-2 focus-visible:ring-slate-400/50 shadow-xs',
  ghost:
    'text-slate-600 hover:bg-slate-100 hover:text-slate-900 ' +
    'dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 ' +
    'focus-visible:ring-2 focus-visible:ring-slate-400/50',
  danger:
    'bg-gradient-to-b from-rose-500 to-rose-600 text-white border border-rose-700 ' +
    'shadow-[0_1px_2px_rgba(225,29,72,0.25)] hover:from-rose-400 hover:to-rose-600 ' +
    'active:from-rose-600 active:to-rose-700 focus-visible:ring-2 focus-visible:ring-rose-500/60',
  outline:
    'border border-slate-300/90 text-slate-700 hover:border-slate-400 hover:bg-slate-50 ' +
    'dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800/80 dark:hover:border-slate-600 ' +
    'focus-visible:ring-2 focus-visible:ring-emerald-500/40',
}

const sizes: Record<ButtonSize, string> = {
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-sm font-semibold gap-2.5',
  icon: 'h-8.5 w-8.5 p-0',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', asChild, loading, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    const isDisabled = disabled || loading

    return (
      <Comp
        ref={ref}
        disabled={isDisabled}
        className={clsx(
          'inline-flex items-center justify-center rounded-lg font-medium cursor-pointer',
          'transition-all duration-150 focus-visible:outline-none',
          'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none select-none',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin shrink-0" />
            <span>{children}</span>
          </>
        ) : (
          children
        )}
      </Comp>
    )
  },
)
Button.displayName = 'Button'
