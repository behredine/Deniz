import { Slot } from '@radix-ui/react-slot'
import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { clsx } from 'clsx'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline'
type Size = 'sm' | 'md' | 'lg' | 'icon'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: Size
  asChild?: boolean
}

const variants: Record<Variant, string> = {
  primary:
    'bg-gradient-to-r from-sky-600 to-teal-600 text-white hover:from-sky-500 hover:to-teal-500 active:from-sky-700 active:to-teal-700 shadow-sm shadow-sky-600/25',
  secondary:
    'bg-sky-50/80 text-slate-800 border border-sky-100 hover:bg-sky-100/80 dark:bg-slate-800/80 dark:text-sky-100 dark:border-slate-700 dark:hover:bg-slate-700',
  ghost:
    'text-slate-600 hover:bg-sky-50/70 hover:text-sky-900 dark:text-slate-300 dark:hover:bg-slate-800/60 dark:hover:text-sky-300',
  danger:
    'bg-rose-600 text-white hover:bg-rose-500 shadow-sm shadow-rose-600/20',
  outline:
    'border border-slate-300 text-slate-700 hover:bg-sky-50/50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800',
}

const sizes: Record<Size, string> = {
  sm: 'h-7 px-2.5 text-xs gap-1.5',
  md: 'h-9 px-3.5 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
  icon: 'h-8 w-8',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'primary', size = 'md', asChild, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button'
    return (
      <Comp
        ref={ref}
        className={clsx(
          'inline-flex items-center justify-center rounded-lg font-medium',
          'transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50',
          'disabled:opacity-50 disabled:pointer-events-none select-none',
          variants[variant],
          sizes[size],
          className,
        )}
        {...props}
      />
    )
  },
)
Button.displayName = 'Button'