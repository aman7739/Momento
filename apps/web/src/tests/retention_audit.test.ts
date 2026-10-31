import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getAuditLog,
  getEventComplianceSummary,
  getUpcomingExpiries,
  setEventRetentionPolicy,
  exportAuditTrail
} from '../lib/compliance'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

describe('Day 32: Retention Policy, Expiry & Compliance Service Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getAuditLog RPC (DPDP Accountability & Article 8)', () => {
    it('fetches paginated audit log entries for an event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          entries: [
            {
              id: 'audit-01',
              event_id: 'evt-audit-100',
              actor_id: 'usr-01',
              actor_name: 'Photographer AK',
              actor_avatar: null,
              actor_role: 'photographer',
              action: 'event_closed',
              target_type: 'event',
              target_id: 'evt-audit-100',
              metadata: { new_status: 'closed' },
              created_at: '2026-10-31T12:00:00Z'
            }
          ],
          total_count: 1,
          event_id: 'evt-audit-100'
        },
        error: null
      } as any)

      const { data, error } = await getAuditLog('evt-audit-100', undefined, 50, 0)

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.total_count).toBe(1)
      expect(data?.entries[0]?.action).toBe('event_closed')
      expect(supabase.rpc).toHaveBeenCalledWith('get_audit_log', {
        p_event_id: 'evt-audit-100',
        p_action_filter: null,
        p_limit: 50,
        p_offset: 0
      })
    })

    it('passes action filter when specified', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          entries: [],
          total_count: 0,
          event_id: 'evt-audit-100'
        },
        error: null
      } as any)

      await getAuditLog('evt-audit-100', 'match_moderated', 20, 0)

      expect(supabase.rpc).toHaveBeenCalledWith('get_audit_log', {
        p_event_id: 'evt-audit-100',
        p_action_filter: 'match_moderated',
        p_limit: 20,
        p_offset: 0
      })
    })
  })

  describe('getEventComplianceSummary RPC', () => {
    it('retrieves aggregate compliance scorecard', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          event_id: 'evt-audit-100',
          event_name: 'Grand Gala 2026',
          status: 'active',
          retention_days: 90,
          expires_at: '2027-01-30T00:00:00Z',
          created_at: '2026-10-31T00:00:00Z',
          days_remaining: 90,
          hours_remaining: 2160,
          is_expired: false,
          total_members: 45,
          consents_granted: 40,
          consents_withdrawn: 2,
          matches_auto: 120,
          matches_accepted: 15,
          matches_rejected: 3,
          matches_review: 0,
          photos_total: 250,
          faces_total: 480,
          audit_events_count: 18
        },
        error: null
      } as any)

      const { data, error } = await getEventComplianceSummary('evt-audit-100')

      expect(error).toBeNull()
      expect(data?.consents_granted).toBe(40)
      expect(data?.consents_withdrawn).toBe(2)
      expect(data?.retention_days).toBe(90)
      expect(supabase.rpc).toHaveBeenCalledWith('get_event_compliance_summary', {
        p_event_id: 'evt-audit-100'
      })
    })
  })

  describe('getUpcomingExpiries RPC', () => {
    it('fetches events nearing expiry threshold', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          upcoming_expiries: [
            {
              event_id: 'evt-exp-01',
              event_name: 'Autumn Music',
              status: 'active',
              user_role: 'owner',
              expires_at: '2026-11-04T12:00:00Z',
              retention_days: 30,
              days_remaining: 4,
              hours_remaining: 96,
              is_expired: false
            }
          ],
          count: 1
        },
        error: null
      } as any)

      const { data, error } = await getUpcomingExpiries(7)

      expect(error).toBeNull()
      expect(data?.count).toBe(1)
      expect(data?.upcoming_expiries[0]?.days_remaining).toBe(4)
      expect(supabase.rpc).toHaveBeenCalledWith('get_upcoming_expiries', {
        p_days_threshold: 7
      })
    })
  })

  describe('setEventRetentionPolicy RPC', () => {
    it('updates retention duration and returns new expiration timestamp', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-audit-100',
          retention_days: 60,
          expires_at: '2026-12-30T00:00:00Z'
        },
        error: null
      } as any)

      const { data, error } = await setEventRetentionPolicy('evt-audit-100', 60)

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.retention_days).toBe(60)
      expect(supabase.rpc).toHaveBeenCalledWith('set_event_retention_policy', {
        p_event_id: 'evt-audit-100',
        p_retention_days: 60
      })
    })

    it('returns error when invalid duration is passed or permission is denied', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Invalid retention policy: must be between 1 and 365 days' }
      } as any)

      const { data, error } = await setEventRetentionPolicy('evt-audit-100', 0)

      expect(data).toBeNull()
      expect(error?.message).toContain('Invalid retention policy')
    })
  })

  describe('exportAuditTrail RPC', () => {
    it('exports complete compliance audit records', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          event_id: 'evt-audit-100',
          event_name: 'Grand Gala 2026',
          export_timestamp: '2026-10-31T16:00:00Z',
          exported_by: 'usr-owner-01',
          total_entries: 2,
          audit_entries: [
            {
              audit_id: 'a-1',
              timestamp: '2026-10-31T10:00:00Z',
              actor: 'Photographer',
              actor_role: 'photographer',
              action: 'event_closed',
              target_type: 'event',
              target_id: 'evt-audit-100',
              metadata: {}
            }
          ]
        },
        error: null
      } as any)

      const { data, error } = await exportAuditTrail('evt-audit-100')

      expect(error).toBeNull()
      expect(data?.total_entries).toBe(2)
      expect(data?.audit_entries[0]?.action).toBe('event_closed')
      expect(supabase.rpc).toHaveBeenCalledWith('export_audit_trail', {
        p_event_id: 'evt-audit-100'
      })
    })
  })
})
