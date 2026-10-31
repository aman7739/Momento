import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  closeEvent,
  reopenEvent,
  archiveEvent,
  purgeEventData,
  checkExpiredEvents
} from '../lib/events'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

describe('Day 31: Event Lifecycle & Data Purge Service Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('closeEvent RPC (FLOW.md Flow 9)', () => {
    it('manually closes an active event and returns closed status', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-lifecycle-100',
          status: 'closed'
        },
        error: null
      } as any)

      const { data, error } = await closeEvent('evt-lifecycle-100')

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.success).toBe(true)
      expect(data?.event_id).toBe('evt-lifecycle-100')
      expect(data?.status).toBe('closed')
      expect(supabase.rpc).toHaveBeenCalledWith('close_event', {
        p_event_id: 'evt-lifecycle-100'
      })
    })

    it('returns error when user is not authorized or event cannot be closed', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Access denied: caller is not the owner' }
      } as any)

      const { data, error } = await closeEvent('evt-stranger')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Access denied')
    })
  })

  describe('reopenEvent RPC', () => {
    it('reopens a closed event back to active', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-lifecycle-100',
          status: 'active'
        },
        error: null
      } as any)

      const { data, error } = await reopenEvent('evt-lifecycle-100')

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.success).toBe(true)
      expect(data?.status).toBe('active')
      expect(supabase.rpc).toHaveBeenCalledWith('reopen_event', {
        p_event_id: 'evt-lifecycle-100'
      })
    })

    it('handles error when trying to reopen an archived event', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Cannot reopen an archived event' }
      } as any)

      const { data, error } = await reopenEvent('evt-archived')

      expect(data).toBeNull()
      expect(error?.message).toContain('Cannot reopen an archived event')
    })
  })

  describe('archiveEvent RPC', () => {
    it('transitions event to archived and enqueues worker cleanup job', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-lifecycle-100',
          status: 'archived',
          job_id: 'job-cleanup-100'
        },
        error: null
      } as any)

      const { data, error } = await archiveEvent('evt-lifecycle-100')

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.success).toBe(true)
      expect(data?.status).toBe('archived')
      expect(data?.job_id).toBe('job-cleanup-100')
      expect(supabase.rpc).toHaveBeenCalledWith('archive_event', {
        p_event_id: 'evt-lifecycle-100'
      })
    })

    it('handles idempotent already_archived response cleanly', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          already_archived: true,
          event_id: 'evt-lifecycle-100',
          status: 'archived'
        },
        error: null
      } as any)

      const { data, error } = await archiveEvent('evt-lifecycle-100')

      expect(error).toBeNull()
      expect(data?.already_archived).toBe(true)
      expect(data?.status).toBe('archived')
    })
  })

  describe('purgeEventData RPC (C-PRIV-03)', () => {
    it('reports counts of deleted matches, embeddings, enrollments, faces, and photos', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'evt-purge-100',
          deleted_matches: 25,
          deleted_embeddings: 10,
          deleted_enrollments: 4,
          deleted_faces: 30,
          deleted_photos: 12
        },
        error: null
      } as any)

      const { data, error } = await purgeEventData('evt-purge-100')

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.deleted_matches).toBe(25)
      expect(data?.deleted_embeddings).toBe(10)
      expect(data?.deleted_photos).toBe(12)
      expect(supabase.rpc).toHaveBeenCalledWith('purge_event_data', {
        p_event_id: 'evt-purge-100'
      })
    })
  })

  describe('checkExpiredEvents RPC', () => {
    it('checks expired events and enqueues cleanup jobs', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          archived_events_count: 3,
          enqueued_jobs_count: 3,
          timestamp: '2026-10-31T16:00:00Z'
        },
        error: null
      } as any)

      const { data, error } = await checkExpiredEvents()

      expect(error).toBeNull()
      expect(data?.archived_events_count).toBe(3)
      expect(data?.enqueued_jobs_count).toBe(3)
      expect(supabase.rpc).toHaveBeenCalledWith('check_and_enqueue_expired_events')
    })
  })
})
