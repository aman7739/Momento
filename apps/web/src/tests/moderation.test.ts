import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchReviewQueue,
  moderateMatch,
  fetchReviewQueueCount
} from '../lib/moderation'
import { supabase } from '../lib/supabase'
import { getSignedDownloadUrl, STORAGE_BUCKETS } from '../lib/storage'
import { SIGNED_URL_EXPIRY_SECONDS } from '../lib/gallery'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

vi.mock('../lib/storage', () => ({
  STORAGE_BUCKETS: {
    ORIGINALS: 'originals',
    THUMBS: 'thumbs',
    SELFIES: 'selfies'
  },
  getSignedDownloadUrl: vi.fn()
}))

describe('Day 29: Photographer Review Queue & Moderation Service Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('fetchReviewQueue RPC & Signed URL Resolution', () => {
    it('calls get_review_queue with correct arguments and resolves 15-min signed thumbnail URLs', async () => {
      const mockReviewItems = [
        {
          match_id: 'match-rev-1',
          photo_id: 'photo-1',
          face_id: 'face-1',
          enrollment_id: 'enr-1',
          guest_user_id: 'user-guest-1',
          guest_name: 'Alice Wonder',
          guest_avatar_url: null,
          similarity: 0.46,
          status: 'review' as const,
          created_at: '2026-10-31T10:00:00Z',
          storage_path: 'originals/evt-1/photo-1.jpg',
          thumbnail_path: 'thumbs/evt-1/photo-1.webp',
          photo_width: 1920,
          photo_height: 1080,
          face_bbox: { x: 100, y: 150, w: 200, h: 220 },
          face_quality: 0.88
        }
      ]

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          items: mockReviewItems,
          total_count: 1,
          event_id: 'evt-1'
        },
        error: null
      } as any)

      vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
        url: 'https://storage.test/thumbs/evt-1/photo-1.webp?signed=true',
        error: null
      })

      const { data, error } = await fetchReviewQueue('evt-1', 25, 0)

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.total_count).toBe(1)
      expect(data?.items.length).toBe(1)
      expect(data?.items[0]?.guest_name).toBe('Alice Wonder')
      expect(data?.items[0]?.similarity).toBe(0.46)
      expect(data?.items[0]?.thumbnail_url).toBe(
        'https://storage.test/thumbs/evt-1/photo-1.webp?signed=true'
      )

      expect(supabase.rpc).toHaveBeenCalledWith('get_review_queue', {
        p_event_id: 'evt-1',
        p_limit: 25,
        p_offset: 0
      })

      expect(getSignedDownloadUrl).toHaveBeenCalledWith(
        STORAGE_BUCKETS.THUMBS,
        'thumbs/evt-1/photo-1.webp',
        SIGNED_URL_EXPIRY_SECONDS
      )
    })

    it('returns empty list cleanly when no review items exist', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          items: [],
          total_count: 0,
          event_id: 'evt-empty'
        },
        error: null
      } as any)

      const { data, error } = await fetchReviewQueue('evt-empty')

      expect(error).toBeNull()
      expect(data?.items).toEqual([])
      expect(data?.total_count).toBe(0)
    })

    it('propagates RPC errors gracefully without unhandled exceptions', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Access denied: caller is not event owner' }
      } as any)

      const { data, error } = await fetchReviewQueue('evt-forbidden')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Access denied')
    })
  })

  describe('moderateMatch (Photographer Moderation Action)', () => {
    it('calls moderate_match with accept action and records status accepted', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          match_id: 'match-rev-1',
          status: 'accepted',
          source: 'photographer'
        },
        error: null
      } as any)

      const { data, error } = await moderateMatch('match-rev-1', 'accept', 'Clear face match')

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.status).toBe('accepted')
      expect(data?.source).toBe('photographer')

      expect(supabase.rpc).toHaveBeenCalledWith('moderate_match', {
        p_match_id: 'match-rev-1',
        p_action: 'accept',
        p_notes: 'Clear face match'
      })
    })

    it('calls moderate_match with reject action and records status rejected', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          match_id: 'match-rev-2',
          status: 'rejected',
          source: 'photographer'
        },
        error: null
      } as any)

      const { data, error } = await moderateMatch('match-rev-2', 'reject')

      expect(error).toBeNull()
      expect(data?.success).toBe(true)
      expect(data?.status).toBe('rejected')
      expect(data?.source).toBe('photographer')

      expect(supabase.rpc).toHaveBeenCalledWith('moderate_match', {
        p_match_id: 'match-rev-2',
        p_action: 'reject',
        p_notes: null
      })
    })

    it('handles moderation error when unauthorized or match missing', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Match match-invalid not found' }
      } as any)

      const { data, error } = await moderateMatch('match-invalid', 'accept')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Match match-invalid not found')
    })
  })

  describe('fetchReviewQueueCount', () => {
    it('returns review queue item count for photographer dashboard', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: 5,
        error: null
      } as any)

      const { count, error } = await fetchReviewQueueCount('evt-1')

      expect(error).toBeNull()
      expect(count).toBe(5)
      expect(supabase.rpc).toHaveBeenCalledWith('get_review_queue_count', {
        p_event_id: 'evt-1'
      })
    })

    it('returns count 0 on error without crashing', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: 'Network timeout' }
      } as any)

      const { count, error } = await fetchReviewQueueCount('evt-1')

      expect(count).toBe(0)
      expect(error).toBeDefined()
    })
  })
})
