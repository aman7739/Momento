import React from 'react'
import { Card } from './ui/card'
import { LucideIcon } from 'lucide-react'

export interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: React.ReactNode
  secondaryAction?: React.ReactNode
  className?: string
  iconClassName?: string
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  className = '',
  iconClassName = 'text-text-muted/50'
}) => {
  return (
    <Card
      role="region"
      aria-label={title}
      className={`p-12 text-center bg-surface border-border flex flex-col items-center justify-center ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-border/60 flex items-center justify-center mb-4 text-text-muted">
        <Icon className={`w-7 h-7 ${iconClassName}`} aria-hidden="true" />
      </div>

      <h3 className="font-bold text-text-primary text-base sm:text-lg mb-1 tracking-tight">
        {title}
      </h3>

      <p className="text-xs sm:text-sm text-text-muted max-w-sm mx-auto mb-6 leading-relaxed">
        {description}
      </p>

      {(action || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      )}
    </Card>
  )
}
