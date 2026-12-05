import React from 'react'
import { cn } from '../lib/utils'

export const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 28 28"
    fill="none"
    aria-hidden="true"
    className={cn('w-7 h-7 shrink-0', className)}
  >
    <rect width="28" height="28" rx="7" fill="rgb(var(--rgb-surface-2))" />
    <path
      d="M6.5 10.5V8.25C6.5 7.28 7.28 6.5 8.25 6.5H10.5M17.5 6.5H19.75C20.72 6.5 21.5 7.28 21.5 8.25V10.5M21.5 17.5V19.75C21.5 20.72 20.72 21.5 19.75 21.5H17.5M10.5 21.5H8.25C7.28 21.5 6.5 20.72 6.5 19.75V17.5"
      stroke="rgb(var(--rgb-text-primary))"
      strokeWidth="1.4"
      strokeLinecap="round"
    />
    <circle cx="14" cy="14" r="3.6" stroke="rgb(var(--rgb-accent))" strokeWidth="1.5" />
    <circle cx="14" cy="14" r="1.1" fill="rgb(var(--rgb-accent))" />
  </svg>
)

export interface ViewfinderCornersProps {
  active?: boolean
  size?: 'sm' | 'md'
  className?: string
}

/**
 * Signature optical L-crop marks used across frames, QR passes, and viewfinder canvases.
 */
export const ViewfinderCorners: React.FC<ViewfinderCornersProps> = ({
  active = false,
  size = 'md',
  className
}) => {
  const dim = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3.5 h-3.5'
  const insetClass = size === 'sm' ? 'inset-2.5' : 'inset-3'
  const tone = active
    ? 'border-accent opacity-100'
    : 'border-text-primary/25 opacity-60 group-hover:opacity-100 group-hover:border-accent/80'

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none absolute z-10 transition-opacity duration-150 ease-out',
        insetClass,
        className
      )}
    >
      <span
        className={cn(
          'absolute top-0 left-0 border-t border-l transition-[border-color,opacity] duration-150 ease-out',
          dim,
          tone
        )}
      />
      <span
        className={cn(
          'absolute top-0 right-0 border-t border-r transition-[border-color,opacity] duration-150 ease-out',
          dim,
          tone
        )}
      />
      <span
        className={cn(
          'absolute bottom-0 left-0 border-b border-l transition-[border-color,opacity] duration-150 ease-out',
          dim,
          tone
        )}
      />
      <span
        className={cn(
          'absolute bottom-0 right-0 border-b border-r transition-[border-color,opacity] duration-150 ease-out',
          dim,
          tone
        )}
      />
    </div>
  )
}
