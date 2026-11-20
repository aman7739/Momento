import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getAuditLog,
  getEventComplianceSummary,
  getUpcomingExpiries,
  setEventRetentionPolicy,
  exportAuditTrail,
  verifyAuditExportIntegrity
} from '../lib/compliance'
import { supabase } from '../lib/supabase'
import type {
  ExportAuditTrailResult,
  EventComplianceSummary,
  GetUpcomingExpiriesResult
} from '../types/database'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

describe('Day 46: Audit Logging, Tamper-Evident History & Regulatory Compliance', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getAuditLog()', () => {
    it('fetches paginated audit logs with action filter', async () => {
      const mockResult = {
        event_id: 'evt-123',
        total_records: 2,
        limit: 50,
        offset: 0,
        audit_log: [
          {
            id: 'log-1',
            event_id: 'evt-123',
            user_id: 'usr-1',
            action: 'event_created',
            metadata: { name: 'Gala 2026' },
            created_at: '2026-11-01T10:00:00Z'
          },
          {
            id: 'log-2',
            event_id: 'evt-123',
            user_id: 'usr-1',
            action: 'photos_uploaded',
            metadata: { count: 25 },
            created_at: '2026-11-01T10:05:00Z'
          }
        ]
      }

      vi.mocked(supabase.rpc).mockResolvedValue({ data: mockResult, error: null } as any)

      const res = await getAuditLog('evt-123', 'photos_uploaded', 20, 10)

      expect(supabase.rpc).toHaveBeenCalledWith('get_audit_log', {
        p_event_id: 'evt-123',
        p_action_filter: 'photos_uploaded',
        p_limit: 20,
        p_offset: 10
      })
      expect(res.error).toBeNull()
      expect(res.data).toEqual(mockResult)
    })

    it('returns error when RPC returns an error', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: { message: 'Unauthorized event access' }
      } as any)

      const res = await getAuditLog('evt-unauthorized')
      expect(res.data).toBeNull()
      expect(res.error).toBeInstanceOf(Error)
      expect(res.error?.message).toBe('Unauthorized event access')
    })
  })

  describe('getEventComplianceSummary()', () => {
    it('fetches compliance summary scorecard', async () => {
      const mockSummary: EventComplianceSummary = {
        event_id: 'evt-123',
        event_name: 'Tech Gala 2026',
        status: 'active',
        retention_days: 30,
        expires_at: '2026-12-01T10:00:00Z',
        created_at: '2026-11-01T10:00:00Z',
        days_remaining: 28,
        hours_remaining: 672,
        is_expired: false,
        total_members: 15,
        consents_granted: 15,
        consents_withdrawn: 1,
        matches_auto: 50,
        matches_accepted: 10,
        matches_rejected: 2,
        matches_review: 5,
        photos_total: 100,
        faces_total: 120,
        audit_events_count: 42
      }

      vi.mocked(supabase.rpc).mockResolvedValue({ data: mockSummary, error: null } as any)

      const res = await getEventComplianceSummary('evt-123')

      expect(supabase.rpc).toHaveBeenCalledWith('get_event_compliance_summary', {
        p_event_id: 'evt-123'
      })
      expect(res.error).toBeNull()
      expect(res.data).toEqual(mockSummary)
      expect(res.data?.consents_granted).toBe(15)
      expect(res.data?.consents_withdrawn).toBe(1)
    })

    it('handles RPC errors gracefully', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: null,
        error: { message: 'Database query timeout' }
      } as any)

      const res = await getEventComplianceSummary('evt-123')
      expect(res.data).toBeNull()
      expect(res.error?.message).toBe('Database query timeout')
    })
  })

  describe('getUpcomingExpiries()', () => {
    it('requests approaching event expirations within the given threshold', async () => {
      const mockExpiries: GetUpcomingExpiriesResult = {
        count: 1,
        upcoming_expiries: [
          {
            event_id: 'evt-expiring',
            event_name: 'Tech Summit',
            status: 'active',
            user_role: 'owner',
            expires_at: '2026-11-25T00:00:00Z',
            retention_days: 30,
            days_remaining: 5,
            hours_remaining: 120,
            is_expired: false
          }
        ]
      }

      vi.mocked(supabase.rpc).mockResolvedValue({ data: mockExpiries, error: null } as any)

      const res = await getUpcomingExpiries(14)

      expect(supabase.rpc).toHaveBeenCalledWith('get_upcoming_expiries', {
        p_days_threshold: 14
      })
      expect(res.error).toBeNull()
      expect(res.data?.upcoming_expiries).toHaveLength(1)
    })
  })

  describe('setEventRetentionPolicy()', () => {
    it('sets retention duration and recalculates expiry timestamp', async () => {
      const mockPolicy = {
        event_id: 'evt-123',
        retention_days: 60,
        expires_at: '2027-01-01T10:00:00Z',
        success: true
      }

      vi.mocked(supabase.rpc).mockResolvedValue({ data: mockPolicy, error: null } as any)

      const res = await setEventRetentionPolicy('evt-123', 60)

      expect(supabase.rpc).toHaveBeenCalledWith('set_event_retention_policy', {
        p_event_id: 'evt-123',
        p_retention_days: 60
      })
      expect(res.error).toBeNull()
      expect(res.data?.retention_days).toBe(60)
    })
  })

  describe('exportAuditTrail()', () => {
    it('calls export_audit_trail RPC', async () => {
      const mockExport: ExportAuditTrailResult = {
        event_id: 'evt-123',
        event_name: 'Conference',
        export_timestamp: '2026-11-20T11:00:00Z',
        exported_by: 'usr-admin',
        total_entries: 1,
        audit_entries: [
          {
            audit_id: 'log-1',
            timestamp: '2026-11-01T10:00:00Z',
            actor: 'usr-1',
            actor_role: 'photographer',
            action: 'event_created',
            target_type: 'event',
            target_id: 'evt-123',
            metadata: { title: 'Conference' }
          }
        ]
      }

      vi.mocked(supabase.rpc).mockResolvedValue({ data: mockExport, error: null } as any)

      const res = await exportAuditTrail('evt-123')

      expect(supabase.rpc).toHaveBeenCalledWith('export_audit_trail', {
        p_event_id: 'evt-123'
      })
      expect(res.error).toBeNull()
      expect(res.data?.total_entries).toBe(1)
    })
  })

  describe('verifyAuditExportIntegrity()', () => {
    it('validates a well-formed chronological audit export without biometrics', () => {
      const validExport: ExportAuditTrailResult = {
        event_id: 'evt-test-1',
        event_name: 'Valid Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-1',
        total_entries: 3,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T10:00:00Z',
            actor: 'usr-1',
            actor_role: 'guest',
            action: 'consent_granted',
            target_type: 'consent',
            target_id: 'c-1',
            metadata: { notice_version: '2026-11-v1' }
          },
          {
            audit_id: '2',
            timestamp: '2026-11-20T10:15:00Z',
            actor: 'usr-1',
            actor_role: 'photographer',
            action: 'photos_uploaded',
            target_type: 'photo',
            target_id: null,
            metadata: { count: 10, batch: 'batch-01' }
          },
          {
            audit_id: '3',
            timestamp: '2026-11-20T10:30:00Z',
            actor: 'usr-1',
            actor_role: 'photographer',
            action: 'retention_policy_updated',
            target_type: 'event',
            target_id: 'evt-test-1',
            metadata: { retention_days: 90 }
          }
        ]
      }

      const check = verifyAuditExportIntegrity(validExport)
      expect(check.valid).toBe(true)
      expect(check.violations).toHaveLength(0)
    })

    it('rejects audit exports missing event_id', () => {
      const invalidExport = {
        event_id: '',
        event_name: 'No ID Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-1',
        total_entries: 0,
        audit_entries: []
      } as ExportAuditTrailResult

      const check = verifyAuditExportIntegrity(invalidExport)
      expect(check.valid).toBe(false)
      expect(check.violations).toContain('Missing event_id in audit export')
    })

    it('detects entries with missing or empty action strings', () => {
      const exportWithEmptyAction: ExportAuditTrailResult = {
        event_id: 'evt-test-2',
        event_name: 'Empty Action Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-1',
        total_entries: 1,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T10:00:00Z',
            actor: 'usr-1',
            actor_role: 'photographer',
            action: '   ',
            target_type: 'event',
            target_id: null,
            metadata: {}
          }
        ]
      }

      const check = verifyAuditExportIntegrity(exportWithEmptyAction)
      expect(check.valid).toBe(false)
      expect(check.violations.some((v) => v.includes('missing action string'))).toBe(true)
    })

    it('detects out-of-order (non-chronological) records', () => {
      const unorderedExport: ExportAuditTrailResult = {
        event_id: 'evt-test-3',
        event_name: 'Unordered Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-1',
        total_entries: 2,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T12:00:00Z',
            actor: 'usr-1',
            actor_role: 'guest',
            action: 'consent_granted',
            target_type: 'consent',
            target_id: 'c-1',
            metadata: {}
          },
          {
            audit_id: '2',
            timestamp: '2026-11-20T10:00:00Z', // Earlier than entry 1!
            actor: 'usr-1',
            actor_role: 'photographer',
            action: 'event_created',
            target_type: 'event',
            target_id: 'evt-test-3',
            metadata: {}
          }
        ]
      }

      const check = verifyAuditExportIntegrity(unorderedExport)
      expect(check.valid).toBe(false)
      expect(check.violations.some((v) => v.includes('out of chronological order'))).toBe(true)
    })

    it('flags C-SEC-06 violations if biometric vectors leak into audit metadata', () => {
      const leakingExport: ExportAuditTrailResult = {
        event_id: 'evt-test-4',
        event_name: 'Leaking Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-1',
        total_entries: 2,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T10:00:00Z',
            actor: 'usr-1',
            actor_role: 'system',
            action: 'photo_processed',
            target_type: 'photo',
            target_id: 'p-1',
            metadata: {
              photo_id: 'p-1',
              embedding: [0.12, 0.45, 0.78] // LEAK!
            }
          },
          {
            audit_id: '2',
            timestamp: '2026-11-20T10:05:00Z',
            actor: 'usr-1',
            actor_role: 'system',
            action: 'selfie_indexed',
            target_type: 'enrollment',
            target_id: 'en-1',
            metadata: {
              vector: [0.33, 0.44] // LEAK!
            }
          }
        ]
      }

      const check = verifyAuditExportIntegrity(leakingExport)
      expect(check.valid).toBe(false)
      expect(check.violations.some((v) => v.includes("leaks biometric key 'embedding'"))).toBe(true)
      expect(check.violations.some((v) => v.includes("leaks biometric key 'vector'"))).toBe(true)
    })
  })
})
