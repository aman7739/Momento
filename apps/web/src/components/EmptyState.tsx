import React from 'react'
import { Card } from './ui/card'
import { LucideIcon } from 'lucide-react'
import { ViewfinderCorners } from './ViewfinderMark'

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
  iconClassName = 'text-text-secondary'
}) => {
  return (
    <Card
      role="region"
      aria-label={title}
      className={`relative p-12 text-center bg-surface border-border flex flex-col items-center justify-center group ${className}`}
    >
      <ViewfinderCorners size="md" />

      <div className="w-12 h-12 rounded-xl bg-surface-2 border border-border flex items-center justify-center mb-4 text-text-secondary">
        <Icon className={`w-5 h-5 ${iconClassName}`} strokeWidth={1.5} aria-hidden="true" />
      </div>

      <h3 className="font-medium text-text-primary text-base sm:text-lg mb-1.5 tracking-tight">
        {title}
      </h3>

      <p className="text-sm text-text-secondary max-w-sm mx-auto mb-6 leading-relaxed">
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
