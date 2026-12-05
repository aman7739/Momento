import React from 'react'

export interface ProgressBarProps {
  progress: number // 0 to 100
  label?: string
  status?: 'idle' | 'uploading' | 'success' | 'error'
  showPercentage?: boolean
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  progress,
  label,
  status = 'uploading',
  showPercentage = true,
  size = 'md',
  className = ''
}) => {
  const clampedProgress = Math.min(Math.max(0, Math.round(progress)), 100)

  const sizeClasses = {
    sm: 'h-1.5',
    md: 'h-2',
    lg: 'h-3'
  }

  const statusColors = {
    idle: 'bg-text-muted',
    uploading: 'bg-accent',
    success: 'bg-success',
    error: 'bg-danger'
  }

  return (
    <div className={`w-full ${className}`}>
      {(label || showPercentage) && (
        <div className="flex items-center justify-between text-xs mb-1.5 font-medium">
          {label && <span className="text-text-secondary truncate pr-2">{label}</span>}
          {showPercentage && (
            <span
              className={`font-mono font-medium ml-auto tabular-figures ${
                status === 'success'
                  ? 'text-success'
                  : status === 'error'
                  ? 'text-danger'
                  : 'text-text-primary'
              }`}
            >
              {clampedProgress}%
            </span>
          )}
        </div>
      )}

      <div
        className={`w-full bg-surface-2 border border-border rounded-full overflow-hidden ${sizeClasses[size]}`}
        role="progressbar"
        aria-valuenow={clampedProgress}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || 'Upload progress'}
      >
        <div
          className={`h-full w-full origin-left transition-transform duration-200 ease-out rounded-full ${statusColors[status]}`}
          style={{ transform: `scaleX(${clampedProgress / 100})` }}
        />
      </div>
    </div>
  )
}
