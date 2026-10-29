import * as React from 'react'
import { cn } from '../../lib/utils'

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'secondary'
    | 'success'
    | 'warning'
    | 'destructive'
    | 'outline'
    | 'amber'
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'default',
  ...props
}) => {
  const baseStyles =
    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-mono font-semibold transition-colors border select-none'

  const variantStyles = {
    default:
      'border-accent/40 bg-accent/15 text-accent',
    amber:
      'border-amber-500/40 bg-amber-500/15 text-amber-400',
    secondary:
      'border-border bg-surface-2 text-text-muted',
    success:
      'border-success/30 bg-success/15 text-success',
    warning:
      'border-warning/30 bg-warning/15 text-warning',
    destructive:
      'border-danger/30 bg-danger/15 text-danger',
    outline:
      'border-border text-text-muted'
  }

  return (
    <div
      className={cn(baseStyles, variantStyles[variant], className)}
      {...props}
    />
  )
}
