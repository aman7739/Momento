import React from 'react'
import { Clock } from 'lucide-react'

interface WorkerWakeNoticeProps {
  message?: string
  className?: string
}

/**
 * Subtle on-demand cold-start notice shown when queued jobs wait >10s
 * while the EC2 ML worker wakes from Stopped state.
 */
export const WorkerWakeNotice: React.FC<WorkerWakeNoticeProps> = ({
  message = 'Waking up (~1–2 min) — queued work will start processing automatically once the ML worker is ready.',
  className = ''
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="worker-wake-notice"
      className={`flex items-start gap-2.5 rounded-xl border border-accent/30 bg-accent/10 px-3.5 py-2.5 text-left text-xs text-text-primary ${className}`}
    >
      <Clock className="w-4 h-4 text-accent shrink-0 mt-0.5 animate-pulse" strokeWidth={1.75} />
      <span className="leading-relaxed">{message}</span>
    </div>
  )
}
