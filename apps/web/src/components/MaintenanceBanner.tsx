import React, { useState, useEffect } from 'react'
import { AlertTriangle, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from './ui/button'

export interface MaintenanceBannerProps {
  isUnavailable?: boolean
  isOffline?: boolean
  message?: string
  retryAfterSeconds?: number
  onRetry?: () => void
  fullscreen?: boolean
}

export const MaintenanceBanner: React.FC<MaintenanceBannerProps> = ({
  isUnavailable = true,
  isOffline = false,
  message = 'FaceFind is temporarily unavailable. Please try again in a few minutes.',
  retryAfterSeconds = 30,
  onRetry,
  fullscreen = false
}) => {
  const [countdown, setCountdown] = useState<number>(retryAfterSeconds)
  const [isRetrying, setIsRetrying] = useState(false)

  useEffect(() => {
    setCountdown(retryAfterSeconds)
  }, [retryAfterSeconds])

  useEffect(() => {
    if (countdown <= 0) return
    const timer = setInterval(() => {
      setCountdown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => clearInterval(timer)
  }, [countdown])

  const handleManualRetry = async () => {
    if (onRetry) {
      setIsRetrying(true)
      try {
        await onRetry()
      } finally {
        setIsRetrying(false)
        setCountdown(retryAfterSeconds)
      }
    }
  }

  if (!isUnavailable && !isOffline) {
    return null
  }

  const title = isOffline ? 'Internet Connection Interrupted' : 'Service Notice (FM-001)'
  const displayMessage = isOffline
    ? 'Your internet connection appears to be offline. Reconnecting automatically when network restores.'
    : message

  if (fullscreen) {
    return (
      <div
        role="alert"
        aria-live="assertive"
        className="fixed inset-0 z-50 bg-background/95 backdrop-blur-md flex items-center justify-center p-4"
        data-testid="maintenance-banner-fullscreen"
      >
        <div className="max-w-md w-full bg-surface border border-warning/40 rounded-2xl p-8 shadow-2xl text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-warning/10 border border-warning/30 flex items-center justify-center text-warning">
            {isOffline ? <WifiOff className="w-7 h-7" /> : <AlertTriangle className="w-7 h-7" />}
          </div>

          <div className="space-y-2">
            <h2 className="text-xl font-bold text-text-primary tracking-tight">{title}</h2>
            <p className="text-sm text-text-muted leading-relaxed">{displayMessage}</p>
          </div>

          {countdown > 0 ? (
            <p className="text-xs font-mono text-text-muted" data-testid="maintenance-countdown">
              Auto-rechecking in <span className="text-accent font-semibold">{countdown}s</span>...
            </p>
          ) : (
            <p className="text-xs font-mono text-success" data-testid="maintenance-ready">
              Ready to retry connection.
            </p>
          )}

          <div className="pt-2">
            <Button
              onClick={handleManualRetry}
              disabled={isRetrying}
              className="w-full bg-accent hover:bg-accent/90 text-white font-medium"
              data-testid="maintenance-retry-btn"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${isRetrying ? 'animate-spin' : ''}`} />
              {isRetrying ? 'Reconnecting...' : 'Check Connection Now'}
            </Button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      role="alert"
      aria-live="polite"
      className="w-full bg-warning/10 border-b border-warning/30 px-4 py-3 flex items-center justify-between gap-4 text-warning-foreground"
      data-testid="maintenance-banner-inline"
    >
      <div className="flex items-center gap-3">
        {isOffline ? <WifiOff className="w-5 h-5 text-warning shrink-0" /> : <AlertTriangle className="w-5 h-5 text-warning shrink-0" />}
        <span className="text-sm font-medium text-text-primary">{displayMessage}</span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {countdown > 0 && (
          <span className="text-xs font-mono text-text-muted hidden sm:inline">
            Retry in {countdown}s
          </span>
        )}
        {onRetry && (
          <Button
            size="sm"
            variant="outline"
            onClick={handleManualRetry}
            disabled={isRetrying}
            className="h-8 text-xs border-warning/40 hover:bg-warning/10"
            data-testid="maintenance-inline-retry-btn"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isRetrying ? 'animate-spin' : ''}`} />
            Retry
          </Button>
        )}
      </div>
    </div>
  )
}
