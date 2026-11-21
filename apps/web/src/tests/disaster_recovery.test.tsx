// @vitest-environment jsdom
/**
 * =============================================================================
 * FaceFind Disaster Recovery & Failover Vitest Suite (Day 53 / FM-001..007)
 * =============================================================================
 * Tests client-side disaster resilience, offline handling, exponential backoff,
 * stuck processing notifications (>15m), and manual retry mechanisms.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react'
import {
  isStuckProcessing,
  getStuckProcessingWarning,
  isNetworkOrServiceUnavailable,
  calculateBackoffSeconds,
  requeueFailedJobs,
  createOfflineNetworkListener
} from '../lib/disaster_recovery'
import { MaintenanceBanner } from '../components/MaintenanceBanner'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn()
    }))
  }
}))

describe('Day 53: Production Disaster Recovery & Failover Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useRealTimers()
  })

  afterEach(() => {
    cleanup()
  })

  describe('FM-001: Supabase Outage & Network Failure Detection', () => {
    it('accurately identifies 503 Service Unavailable and network failure errors', () => {
      expect(isNetworkOrServiceUnavailable('Error: 503 Service Unavailable')).toBe(true)
      expect(isNetworkOrServiceUnavailable(new Error('Failed to fetch'))).toBe(true)
      expect(isNetworkOrServiceUnavailable({ status: 503, message: 'Server down' })).toBe(true)
      expect(isNetworkOrServiceUnavailable({ code: 'ECONNREFUSED' })).toBe(true)
      expect(isNetworkOrServiceUnavailable({ status: 504, message: 'Gateway Timeout' })).toBe(true)

      // Legitimate business logic errors are not network outages
      expect(isNetworkOrServiceUnavailable(new Error('Invalid password'))).toBe(false)
      expect(isNetworkOrServiceUnavailable({ status: 400, message: 'Bad request' })).toBe(false)
      expect(isNetworkOrServiceUnavailable(null)).toBe(false)
    })

    it('calculates exponential backoff capped at 30 seconds', () => {
      expect(calculateBackoffSeconds(1)).toBe(1)
      expect(calculateBackoffSeconds(2)).toBe(2)
      expect(calculateBackoffSeconds(3)).toBe(4)
      expect(calculateBackoffSeconds(4)).toBe(8)
      expect(calculateBackoffSeconds(5)).toBe(16)
      expect(calculateBackoffSeconds(6)).toBe(30) // capped at 30
      expect(calculateBackoffSeconds(10)).toBe(30) // capped at 30
    })

    it('attaches and cleans up window online/offline event listeners', () => {
      const addSpy = vi.spyOn(window, 'addEventListener')
      const removeSpy = vi.spyOn(window, 'removeEventListener')

      const statusCallback = vi.fn()
      const cleanup = createOfflineNetworkListener(statusCallback)

      expect(addSpy).toHaveBeenCalledWith('online', expect.any(Function))
      expect(addSpy).toHaveBeenCalledWith('offline', expect.any(Function))

      cleanup()
      expect(removeSpy).toHaveBeenCalledWith('online', expect.any(Function))
      expect(removeSpy).toHaveBeenCalledWith('offline', expect.any(Function))
    })
  })

  describe('FM-002: Worker Crash & Stuck Job Processing Detection', () => {
    it('detects photos stuck in processing when runtime exceeds 15 minutes', () => {
      const now = Date.now()
      const tenMinutesAgo = new Date(now - 10 * 60 * 1000).toISOString()
      const sixteenMinutesAgo = new Date(now - 16 * 60 * 1000).toISOString()

      // < 15 minutes is not stuck
      expect(isStuckProcessing(tenMinutesAgo, 15)).toBe(false)
      expect(getStuckProcessingWarning(tenMinutesAgo, 15)).toBeNull()

      // > 15 minutes is stuck (FM-002)
      expect(isStuckProcessing(sixteenMinutesAgo, 15)).toBe(true)
      const warning = getStuckProcessingWarning(sixteenMinutesAgo, 15)
      expect(warning).toContain('Processing taking longer than expected')
      expect(warning).toContain('background workers are recovering')
    })

    it('handles invalid or empty dates gracefully without throwing', () => {
      expect(isStuckProcessing(null)).toBe(false)
      expect(isStuckProcessing(undefined)).toBe(false)
      expect(isStuckProcessing('invalid-date-string')).toBe(false)
      expect(getStuckProcessingWarning(null)).toBeNull()
    })

    it('requeueFailedJobs RPC triggers recovery for failed or stuck jobs', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({ data: 3, error: null } as any)

      const result = await requeueFailedJobs('event-dr-101')
      expect(result.success).toBe(true)
      expect(result.requeued_count).toBe(3)
      expect(rpcMock).toHaveBeenCalledWith('reclaim_stale_jobs', {
        p_stale_interval_minutes: 0
      })
    })

    it('requeueFailedJobs returns error when eventId is missing or RPC fails', async () => {
      const emptyResult = await requeueFailedJobs('')
      expect(emptyResult.success).toBe(false)
      expect(emptyResult.error?.message).toContain('Event ID is required')

      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('Permission denied') } as any)

      const failResult = await requeueFailedJobs('event-dr-102')
      expect(failResult.success).toBe(false)
      expect(failResult.error?.message).toContain('Permission denied')
    })
  })

  describe('MaintenanceBanner Component (FM-001 User Feedback)', () => {
    it('renders fullscreen maintenance banner on platform outage', () => {
      render(
        <MaintenanceBanner
          isUnavailable={true}
          fullscreen={true}
          message="FaceFind is temporarily unavailable. Please try again in a few minutes."
          retryAfterSeconds={15}
        />
      )

      expect(screen.getByTestId('maintenance-banner-fullscreen')).toBeDefined()
      expect(screen.getByText('Service Notice (FM-001)')).toBeDefined()
      expect(
        screen.getByText('FaceFind is temporarily unavailable. Please try again in a few minutes.')
      ).toBeDefined()
      expect(screen.getByTestId('maintenance-countdown').textContent).toContain('15s')
    })

    it('renders offline warning when client network is disconnected', () => {
      render(
        <MaintenanceBanner
          isUnavailable={true}
          isOffline={true}
          fullscreen={false}
        />
      )

      expect(screen.getByTestId('maintenance-banner-inline')).toBeDefined()
      expect(
        screen.getByText(/internet connection appears to be offline/i)
      ).toBeDefined()
    })

    it('triggers onRetry callback when user clicks retry button', async () => {
      const retrySpy = vi.fn().mockResolvedValue(undefined)

      render(
        <MaintenanceBanner
          isUnavailable={true}
          fullscreen={true}
          onRetry={retrySpy}
          retryAfterSeconds={10}
        />
      )

      const retryBtn = screen.getByTestId('maintenance-retry-btn')
      await act(async () => {
        fireEvent.click(retryBtn)
      })

      expect(retrySpy).toHaveBeenCalledTimes(1)
    })

    it('returns null when service is available and online', () => {
      const { container } = render(
        <MaintenanceBanner isUnavailable={false} isOffline={false} />
      )
      expect(container.firstChild).toBeNull()
    })
  })
})
