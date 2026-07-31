import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md text-[13px] font-semibold transition-[color,background-color,border-color,transform] duration-120 disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none active:scale-[0.98]',
  {
    variants: {
      variant: {
        default: 'bg-crimson text-white hover:bg-crimson-hover',
        outline: 'border border-line bg-white text-ink hover:border-line-strong hover:bg-surface',
        ghost: 'bg-transparent text-ink hover:bg-surface',
      },
      size: {
        default: 'px-4',
        sm: 'px-3 text-[12px]',
        lg: 'min-h-11 px-5 text-[14px]',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />
  )
)
Button.displayName = 'Button'
