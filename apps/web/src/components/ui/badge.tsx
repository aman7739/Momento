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
    'inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-mono font-normal border select-none'

  const variantStyles = {
    default:
      'border-accent/30 bg-accent/10 text-accent',
    amber:
      'border-accent/30 bg-accent/10 text-accent',
    secondary:
      'border-border bg-surface-2 text-text-secondary',
    success:
      'border-success/25 bg-success/10 text-success',
    warning:
      'border-warning/30 bg-warning/10 text-warning',
    destructive:
      'border-danger/30 bg-danger/10 text-danger',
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
