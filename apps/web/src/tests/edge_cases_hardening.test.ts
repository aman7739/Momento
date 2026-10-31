import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  moderateMatch,
  fetchReviewQueue,
  fetchReviewQueueCount
} from '../lib/moderation'
import {
  withdrawConsent,
  verifyDataDeletion
} from '../lib/consent'
import {
  setEventRetentionPolicy,
  getEventComplianceSummary,
  exportAuditTrail
} from '../lib/compliance'
import {
  closeEvent,
  reopenEvent,
  archiveEvent
} from '../lib/events'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

vi.mock('../lib/storage', () => ({
  getSignedDownloadUrl: vi.fn().mockImplementation(async (_bucket: string, path: string) => ({
    url: `https://storage/signed/${path}`,
    error: null
  }))
}))

describe('Day 34: Week 5 Edge Case Hardening & Security Boundary Test Suite', () => {
  const TEST_EVENT_ID = 'e0000000-0000-0000-0000-000000000034'
  const TEST_MATCH_ID = 'm0000000-0000-0000-0000-000000000034'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ---------------------------------------------------------------------------
  // 1. Match Moderation Edge Cases
  // ---------------------------------------------------------------------------
  describe('Match Moderation Boundary Hardening', () => {
    it('returns error when moderating a match on an archived event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Cannot moderate matches for an archived event')
      } as any)

      const result = await moderateMatch(TEST_MATCH_ID, 'accept')
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Cannot moderate matches for an archived event')
    })

    it('rejects moderation when caller is not the event owner', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner of event')
      } as any)

      const result = await moderateMatch(TEST_MATCH_ID, 'reject')
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Access denied')
    })

    it('handles non-existent match ID gracefully', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Match not found')
      } as any)

      const result = await moderateMatch('non-existent-match', 'accept')
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Match not found')
    })

    it('blocks stranger from fetching review queue or review queue count', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner of event')
      } as any)

      const queueRes = await fetchReviewQueue(TEST_EVENT_ID)
      expect(queueRes.data).toBeNull()
      expect(queueRes.error?.message).toContain('Access denied')

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner of event')
      } as any)

      const countRes = await fetchReviewQueueCount(TEST_EVENT_ID)
      expect(countRes.count).toBe(0)
      expect(countRes.error?.message).toContain('Access denied')
    })
  })

  // ---------------------------------------------------------------------------
  // 2. Consent Withdrawal Idempotency & Edge Cases
  // ---------------------------------------------------------------------------
  describe('Consent Withdrawal Idempotency & Verification', () => {
    it('handles repeated consent withdrawal idempotently without crashing', async () => {
      // First call succeeds with normal deletion
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: TEST_EVENT_ID,
          embeddings_deleted: 3,
          matches_deleted: 2
        },
        error: null
      } as any)

      const firstCall = await withdrawConsent(TEST_EVENT_ID)
      expect(firstCall.data?.success).toBe(true)
      expect(firstCall.data?.embeddings_deleted).toBe(3)

      // Second call returns already_withdrawn = true idempotently
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          already_withdrawn: true,
          event_id: TEST_EVENT_ID,
          embeddings_deleted: 0,
          matches_deleted: 0
        },
        error: null
      } as any)

      const secondCall = await withdrawConsent(TEST_EVENT_ID)
      expect(secondCall.data?.success).toBe(true)
      expect(secondCall.data?.already_withdrawn).toBe(true)
      expect(secondCall.data?.embeddings_deleted).toBe(0)
    })

    it('blocks stranger from verifying another user deletion', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller cannot verify deletion for another user')
      } as any)

      const result = await verifyDataDeletion(TEST_EVENT_ID, 'other-user-uuid')
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Access denied')
    })
  })

  // ---------------------------------------------------------------------------
  // 3. Retention Policy & Compliance Boundary Hardening
  // ---------------------------------------------------------------------------
  describe('Retention Policy & Compliance Security Boundaries', () => {
    it('rejects invalid retention days (< 1 or > 365)', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Invalid retention policy: must be between 1 and 365 days')
      } as any)

      const result = await setEventRetentionPolicy(TEST_EVENT_ID, 0)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Invalid retention policy')
    })

    it('rejects retention policy change on an archived event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Cannot modify retention policy of an archived event')
      } as any)

      const result = await setEventRetentionPolicy(TEST_EVENT_ID, 60)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Cannot modify retention policy of an archived event')
    })

    it('blocks stranger from exporting audit trail', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner of event')
      } as any)

      const result = await exportAuditTrail(TEST_EVENT_ID)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Access denied')
    })

    it('blocks stranger from reading compliance summary', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner of event')
      } as any)

      const result = await getEventComplianceSummary(TEST_EVENT_ID)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Access denied')
    })
  })

  // ---------------------------------------------------------------------------
  // 4. Lifecycle State Machine Transitions
  // ---------------------------------------------------------------------------
  describe('Lifecycle State Machine Transitions', () => {
    it('blocks reopening an already archived event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Cannot reopen an archived event')
      } as any)

      const result = await reopenEvent(TEST_EVENT_ID)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Cannot reopen an archived event')
    })

    it('blocks closing an already archived event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Cannot close an archived event')
      } as any)

      const result = await closeEvent(TEST_EVENT_ID)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Cannot close an archived event')
    })

    it('blocks strangers from archiving an event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Access denied: caller is not the owner')
      } as any)

      const result = await archiveEvent(TEST_EVENT_ID)
      expect(result.data).toBeNull()
      expect(result.error?.message).toContain('Access denied')
    })
  })
})
