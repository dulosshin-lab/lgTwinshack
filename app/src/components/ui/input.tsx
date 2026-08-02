import * as React from 'react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        'h-10 w-full rounded-md border border-line-strong bg-white px-3 text-[11px] tabular-nums text-ink placeholder:text-faint',
        'transition-colors hover:border-muted focus-visible:border-crimson focus-visible:outline-none disabled:bg-surface disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
)
Input.displayName = 'Input'

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        'h-10 w-full rounded-md border border-line-strong bg-white px-3 text-[11px] text-ink',
        'transition-colors hover:border-muted focus-visible:border-crimson focus-visible:outline-none disabled:bg-surface disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
)
Select.displayName = 'Select'
