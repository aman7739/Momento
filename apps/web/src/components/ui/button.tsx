import * as React from 'react'
import { cn } from '../../lib/utils'

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'amber' | 'success'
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
      'inline-flex items-center justify-center whitespace-nowrap rounded-[10px] text-sm font-medium transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:pointer-events-none disabled:opacity-50 select-none cursor-pointer'

    const variantStyles = {
      default:
        'bg-text-primary hover:opacity-90 text-bg shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]',
      amber:
        'bg-accent hover:bg-accent-hover text-accent-ink font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
      success:
        'bg-success hover:opacity-90 text-success-ink font-medium shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]',
      destructive:
        'bg-danger hover:opacity-90 text-[#FDFBF7]',
      outline:
        'border border-border bg-surface hover:bg-surface-2 text-text-primary',
      secondary:
        'bg-surface-2 hover:bg-border/60 text-text-primary border border-border',
      ghost:
        'hover:bg-surface-2 text-text-secondary hover:text-text-primary'
    }

    const sizeStyles = {
      default: 'h-10 px-4 py-2 min-h-[40px]',
      sm: 'h-9 rounded-lg px-3.5 text-[13px] min-h-[36px]',
      lg: 'h-11 rounded-[10px] px-5 text-sm min-h-[44px]',
      icon: 'h-9 w-9 min-h-[36px] min-w-[36px] p-0'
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
