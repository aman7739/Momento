import * as React from 'react'
import { cn } from '../../lib/utils'

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'amber'
  size?: 'default' | 'sm' | 'lg' | 'icon'
  loading?: boolean
  asChild?: boolean
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = 'default',
      size = 'default',
      loading = false,
      disabled,
      asChild = false,
      children,
      ...props
    },
    ref
  ) => {
    const baseStyles =
      'inline-flex items-center justify-center whitespace-nowrap rounded-xl text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer'

    const variantStyles = {
      default:
        'bg-accent hover:bg-accent-hover text-white shadow-sm active:translate-y-[0.5px]',
      amber:
        'bg-amber-500 hover:bg-amber-600 text-stone-950 font-bold shadow-sm active:translate-y-[0.5px]',
      destructive:
        'bg-danger hover:bg-red-600 text-white shadow-sm active:translate-y-[0.5px]',
      outline:
        'border border-border bg-surface/60 hover:bg-surface-2 text-text-primary hover:text-white',
      secondary:
        'bg-surface-2 hover:bg-surface text-text-primary border border-border/80',
      ghost:
        'hover:bg-surface-2 text-text-muted hover:text-text-primary'
    }

    const sizeStyles = {
      default: 'h-10 px-4 py-2 min-h-[40px]',
      sm: 'h-8 rounded-lg px-3 text-xs min-h-[32px]',
      lg: 'h-12 rounded-xl px-6 text-base min-h-[48px]',
      icon: 'h-10 w-10 min-h-[40px] min-w-[40px] p-0'
    }

    const combinedClass = cn(
      baseStyles,
      variantStyles[variant],
      sizeStyles[size],
      className
    )

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<{ className?: string; children?: React.ReactNode }>
      return React.cloneElement(child, {
        className: cn(combinedClass, child.props.className),
        ...props
      } as any)
    }

    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={combinedClass}
        {...props}
      >
        {loading && (
          <span className="w-3.5 h-3.5 mr-2 border-2 border-current border-t-transparent rounded-full animate-spin shrink-0" />
        )}
        {children}
      </button>
    )
  }
)

Button.displayName = 'Button'
