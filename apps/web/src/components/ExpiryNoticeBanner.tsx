import React from 'react'
import { AlertTriangle, Clock } from 'lucide-react'
import { Card } from './ui/card'
import type { UpcomingExpiryNotice } from '../types/database'

interface ExpiryNoticeBannerProps {
  notice: UpcomingExpiryNotice
  onDismiss?: () => void
}

export const ExpiryNoticeBanner: React.FC<ExpiryNoticeBannerProps> = ({ notice }) => {
  const isUrgent = notice.days_remaining <= 3

  return (
    <Card
      className={`p-4 mb-6 border ${
        isUrgent
          ? 'bg-danger/10 border-danger/25 text-danger'
          : 'bg-warning/10 border-warning/25 text-warning'
      }`}
      role="alert"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`p-2 rounded-lg shrink-0 ${
              isUrgent ? 'bg-danger/15 text-danger' : 'bg-warning/15 text-warning'
            }`}
          >
            <AlertTriangle className="w-4 h-4" strokeWidth={1.5} />
          </div>
          <div>
            <h4 className="text-sm font-medium text-text-primary flex items-center gap-2">
              <span>Data Retention Notice:</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded bg-surface border border-border">
                {notice.event_name}
              </span>
            </h4>
            <p className="text-xs text-text-secondary mt-1 leading-relaxed">
              {notice.is_expired ? (
                <>This event has reached its retention expiry. Automated cascade cleanup is enqueued per C-PRIV-03.</>
              ) : (
                <>
                  This event is scheduled for automated data purge in{' '}
                  <strong className={isUrgent ? 'text-danger font-mono font-medium' : 'text-warning font-mono font-medium'}>
                    {notice.days_remaining} {notice.days_remaining === 1 ? 'day' : 'days'}
                  </strong>{' '}
                  ({new Date(notice.expires_at).toLocaleDateString()}). All photo assets and 512-D face vector embeddings will be permanently deleted per privacy policy.
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-mono text-xs self-start sm:self-center shrink-0">
          <span className="flex items-center gap-1.5 text-text-muted tabular-figures">
            <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
            {notice.hours_remaining}h remaining
          </span>
        </div>
      </div>
    </Card>
  )
}
