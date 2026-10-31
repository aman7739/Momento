import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  withdrawConsent,
  verifyDataDeletion,
  leaveEvent
} from '../lib/consent'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

describe('Day 30: Consent Withdrawal & Data Deletion Service Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('withdrawConsent RPC (FLOW.md Flow 8 & C-PRIV-03)', () => {
    it('executes consent withdrawal and reports counts of deleted embeddings and matches', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-100',
          enrollment_id: 'enr-100',
          withdrawn_at: '2026-10-31T15:00:00Z',
          embeddings_deleted: 3,
          matches_deleted: 8
        },
        error: null
      } as any)

      const { data, error } = await withdrawConsent('evt-100')

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.success).toBe(true)
      expect(data?.embeddings_deleted).toBe(3)
      expect(data?.matches_deleted).toBe(8)
      expect(data?.withdrawn_at).toBe('2026-10-31T15:00:00Z')

      expect(supabase.rpc).toHaveBeenCalledWith('withdraw_consent', {
        p_event_id: 'evt-100'
      })
    })

    it('handles idempotent already_withdrawn response cleanly', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          already_withdrawn: true,
          event_id: 'evt-100',
          withdrawn_at: '2026-10-31T14:30:00Z',
          embeddings_deleted: 0,
          matches_deleted: 0
        },
        error: null
      } as any)

      const { data, error } = await withdrawConsent('evt-100')

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.already_withdrawn).toBe(true)
      expect(data?.embeddings_deleted).toBe(0)
    })

    it('propagates RPC error when consent record does not exist', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'No consent record found for user in event evt-missing' }
      } as any)

      const { data, error } = await withdrawConsent('evt-missing')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('No consent record found')
    })
  })

  describe('verifyDataDeletion RPC (ROLLBACK.md §6)', () => {
    it('verifies clean state with zero embeddings and zero matches', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          is_clean: true,
          event_id: 'evt-100',
          user_id: 'usr-100',
          enrollment_id: 'enr-100',
          embeddings_count: 0,
          matches_count: 0,
          consent_withdrawn: true,
          withdrawn_at: '2026-10-31T15:00:00Z',
          enrollment_status: 'withdrawn'
        },
        error: null
      } as any)

      const { data, error } = await verifyDataDeletion('evt-100', 'usr-100')

      expect(error).toBeNull()
      expect(data?.is_clean).toBe(true)
      expect(data?.embeddings_count).toBe(0)
      expect(data?.matches_count).toBe(0)
      expect(data?.consent_withdrawn).toBe(true)
      expect(data?.enrollment_status).toBe('withdrawn')

      expect(supabase.rpc).toHaveBeenCalledWith('verify_deletion', {
        p_event_id: 'evt-100',
        p_user_id: 'usr-100'
      })
    })

    it('reports failure when residual data exists', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          is_clean: false,
          event_id: 'evt-100',
          user_id: 'usr-100',
          enrollment_id: 'enr-100',
          embeddings_count: 1,
          matches_count: 0,
          consent_withdrawn: true,
          withdrawn_at: '2026-10-31T15:00:00Z',
          enrollment_status: 'complete'
        },
        error: null
      } as any)

      const { data, error } = await verifyDataDeletion('evt-100')

      expect(error).toBeNull()
      expect(data?.is_clean).toBe(false)
      expect(data?.embeddings_count).toBe(1)
    })
  })

  describe('leaveEvent RPC (FEATURE.md §9)', () => {
    it('updates member status to left and confirms biometric purge', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-100',
          status: 'left',
          biometrics_purged: true
        },
        error: null
      } as any)

      const { data, error } = await leaveEvent('evt-100')

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.status).toBe('left')
      expect(data?.biometrics_purged).toBe(true)

      expect(supabase.rpc).toHaveBeenCalledWith('leave_event', {
        p_event_id: 'evt-100'
      })
    })
  })
})
