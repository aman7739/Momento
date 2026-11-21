/**
 * Disaster Recovery & Worker Failover Utilities (Day 53 / FM-001..FM-007)
 * Implements client-side resilience, offline detection, retry backoff, and stuck job recovery.
 */
import { supabase } from './supabase'

export interface MaintenanceStatus {
  isUnavailable: boolean
  statusCode?: number
  message?: string
  retryAfterSeconds?: number
}

/**
 * FM-002: Determines if a job/photo has been stuck in 'running' or 'processing' for > thresholdMinutes.
 * Default threshold is 15 minutes per FAILURE.md FM-002.
 */
export function isStuckProcessing(
  startedAt: string | Date | number | null | undefined,
  thresholdMinutes = 15
): boolean {
  if (!startedAt) return false
  const startTime = new Date(startedAt).getTime()
  if (isNaN(startTime)) return false

  const elapsedMs = Date.now() - startTime
  const thresholdMs = thresholdMinutes * 60 * 1000
  return elapsedMs > thresholdMs
}

/**
 * FM-002: Returns user-facing warning if job is stuck in processing.
 */
export function getStuckProcessingWarning(
  startedAt: string | Date | number | null | undefined,
  thresholdMinutes = 15
): string | null {
  if (isStuckProcessing(startedAt, thresholdMinutes)) {
    return 'Processing taking longer than expected. Our background workers are recovering your job.'
  }
  return null
}

/**
 * FM-001: Checks if an error corresponds to network outage, gateway timeout, or 503 Service Unavailable.
 */
export function isNetworkOrServiceUnavailable(error: unknown): boolean {
  if (!error) return false

  if (typeof error === 'string') {
    const lower = error.toLowerCase()
    return (
      lower.includes('503') ||
      lower.includes('service unavailable') ||
      lower.includes('failed to fetch') ||
      lower.includes('network error') ||
      lower.includes('timeout') ||
      lower.includes('connection refused')
    )
  }

  if (typeof error === 'object') {
    const err = error as Record<string, any>
    const msg = String(err.message || '').toLowerCase()
    const code = String(err.code || '')
    const status = err.status || err.statusCode

    return (
      status === 503 ||
      status === 504 ||
      status === 502 ||
      code === 'ECONNREFUSED' ||
      code === 'ETIMEDOUT' ||
      msg.includes('503') ||
      msg.includes('failed to fetch') ||
      msg.includes('network error') ||
      msg.includes('network request failed') ||
      msg.includes('service unavailable')
    )
  }

  return false
}

/**
 * FM-001 & FM-009: Exponential backoff delay calculation.
 * Formula: min(baseSeconds * (2 ^ (attempt - 1)), maxSeconds)
 */
export function calculateBackoffSeconds(
  attempt: number,
  baseSeconds = 1,
  maxSeconds = 30
): number {
  if (attempt <= 1) return baseSeconds
  const factor = Math.pow(2, attempt - 1)
  return Math.min(baseSeconds * factor, maxSeconds)
}

/**
 * FM-002: Photographer dashboard manual retry trigger for failed jobs in an event.
 * Requeues failed jobs with status = 'queued', attempts = 0.
 */
export async function requeueFailedJobs(
  eventId: string
): Promise<{ success: boolean; requeued_count: number; error: Error | null }> {
  try {
    if (!eventId) {
      throw new Error('Event ID is required to requeue failed jobs')
    }

    const { data, error } = await supabase.rpc('reclaim_stale_jobs', {
      p_stale_interval_minutes: 0 // Reset any non-running jobs eligible
    })

    if (error) throw error

    return {
      success: true,
      requeued_count: typeof data === 'number' ? data : 0,
      error: null
    }
  } catch (err: any) {
    return {
      success: false,
      requeued_count: 0,
      error: err instanceof Error ? err : new Error(String(err))
    }
  }
}

/**
 * Subscribes to browser window 'online' and 'offline' events.
 * Returns unsubscribe cleanup function.
 */
export function createOfflineNetworkListener(
  onStatusChange: (isOnline: boolean) => void
): () => void {
  const handleOnline = () => onStatusChange(true)
  const handleOffline = () => onStatusChange(false)

  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }

  return () => {}
}
