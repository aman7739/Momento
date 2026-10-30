import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchMyPhotos,
  getPhotoDownloadUrl,
  reportMatchNotMe,
  downloadBatchPhotos,
  submitGuestInquiry,
  SIGNED_URL_EXPIRY_SECONDS
} from '../lib/gallery'
import { supabase } from '../lib/supabase'
import { getSignedDownloadUrl, STORAGE_BUCKETS } from '../lib/storage'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    storage: {
      from: vi.fn()
    }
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

describe('Day 25: Guest Private Gallery & Match Interaction Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('C-SEC-04 & C-SEC-06 Privacy & Security Specifications', () => {
    it('enforces 15-minute (900s) signed URL expiry constant', () => {
      expect(SIGNED_URL_EXPIRY_SECONDS).toBe(900)
    })

    it('never leaks vector embeddings or similarity scores to client (C-SEC-06)', async () => {
      const mockRawPhotos = [
        {
          match_id: 'match-1',
          photo_id: 'photo-1',
          storage_path: 'originals/e1/p1.jpg',
          thumbnail_path: 'thumbs/e1/p1.webp',
          status: 'auto',
          created_at: '2026-10-30T20:00:00Z',
          photo_created_at: '2026-10-30T19:50:00Z',
          width: 1920,
          height: 1080
        }
      ]

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          photos: mockRawPhotos,
          next_cursor: null,
          has_more: false,
          total_count: 1
        },
        error: null
      } as any)

      vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
        url: 'https://storage.facefind.test/thumbs/signed-token-123',
        error: null
      })

      const { data, error } = await fetchMyPhotos('e0000000-0000-0000-0000-000000000001')

      expect(error).toBeNull()
      expect(data).toBeDefined()
      expect(data?.photos).toHaveLength(1)

      const photo = data!.photos[0]
      expect(photo).toHaveProperty('match_id', 'match-1')
      expect(photo).toHaveProperty('photo_id', 'photo-1')
      expect(photo).toHaveProperty('thumbnail_url', 'https://storage.facefind.test/thumbs/signed-token-123')
      expect(photo).toHaveProperty('thumbnail_expires_at')

      // Strictly verify no embeddings or similarity scores are present
      expect((photo as any).embedding).toBeUndefined()
      expect((photo as any).similarity).toBeUndefined()
      expect((photo as any).vector).toBeUndefined()
    })
  })

  describe('fetchMyPhotos RPC & Signed Thumbnail Resolution', () => {
    it('requests signed URLs from thumbs bucket for each returned photo', async () => {
      const mockPhotos = [
        {
          match_id: 'm1',
          photo_id: 'p1',
          storage_path: 'originals/e1/p1.jpg',
          thumbnail_path: 'thumbs/e1/p1.webp',
          status: 'auto',
          created_at: '2026-10-30T21:00:00Z'
        },
        {
          match_id: 'm2',
          photo_id: 'p2',
          storage_path: 'originals/e1/p2.jpg',
          thumbnail_path: 'thumbs/e1/p2.webp',
          status: 'accepted',
          created_at: '2026-10-30T20:55:00Z'
        }
      ]

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          photos: mockPhotos,
          next_cursor: '2026-10-30T20:55:00Z',
          has_more: true,
          total_count: 15
        },
        error: null
      } as any)

      vi.mocked(getSignedDownloadUrl)
        .mockResolvedValueOnce({ url: 'https://test.url/p1-thumb', error: null })
        .mockResolvedValueOnce({ url: 'https://test.url/p2-thumb', error: null })

      const { data, error } = await fetchMyPhotos('e1', 'cursor-123', 10)

      expect(error).toBeNull()
      expect(supabase.rpc).toHaveBeenCalledWith('get_my_photos', {
        p_event_id: 'e1',
        p_cursor: 'cursor-123',
        p_limit: 10
      })

      expect(getSignedDownloadUrl).toHaveBeenCalledTimes(2)
      expect(getSignedDownloadUrl).toHaveBeenCalledWith(STORAGE_BUCKETS.THUMBS, 'thumbs/e1/p1.webp', 900)
      expect(getSignedDownloadUrl).toHaveBeenCalledWith(STORAGE_BUCKETS.THUMBS, 'thumbs/e1/p2.webp', 900)

      expect(data?.photos?.[0]?.thumbnail_url).toBe('https://test.url/p1-thumb')
      expect(data?.photos?.[1]?.thumbnail_url).toBe('https://test.url/p2-thumb')
      expect(data?.has_more).toBe(true)
      expect(data?.total_count).toBe(15)
    })

    it('returns empty photos array when RPC returns null or empty payload', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: null
      } as any)

      const { data, error } = await fetchMyPhotos('e1')

      expect(error).toBeNull()
      expect(data?.photos).toEqual([])
      expect(data?.has_more).toBe(false)
      expect(data?.total_count).toBe(0)
    })

    it('propagates RPC error when get_my_photos fails', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Database connection failed')
      } as any)

      const { data, error } = await fetchMyPhotos('e1')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Database connection failed')
    })
  })

  describe('getPhotoDownloadUrl (High-Resolution Original Download)', () => {
    it('verifies access via RPC and generates 15-minute signed original URL', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          photo_id: 'photo-99',
          event_id: 'event-1',
          storage_path: 'originals/event-1/photo-99.jpg',
          allowed: true
        },
        error: null
      } as any)

      vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
        url: 'https://storage.facefind.test/originals/signed-photo-99.jpg',
        error: null
      })

      const { data, error } = await getPhotoDownloadUrl('photo-99')

      expect(error).toBeNull()
      expect(supabase.rpc).toHaveBeenCalledWith('get_photo_download_access', {
        p_photo_id: 'photo-99'
      })
      expect(getSignedDownloadUrl).toHaveBeenCalledWith(
        STORAGE_BUCKETS.ORIGINALS,
        'originals/event-1/photo-99.jpg',
        900
      )
      expect(data?.photo_id).toBe('photo-99')
      expect(data?.original_url).toBe('https://storage.facefind.test/originals/signed-photo-99.jpg')
    })

    it('returns error when user does not have match access to the photo', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          photo_id: 'photo-secret',
          storage_path: null,
          allowed: false,
          error: 'Access denied: No accepted match or event ownership'
        },
        error: null
      } as any)

      const { data, error } = await getPhotoDownloadUrl('photo-secret')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Access denied')
    })
  })

  describe('reportMatchNotMe (FLOW.md Flow 6 False Positive Reporting)', () => {
    it('calls report_match_not_me RPC and transitions status to rejected', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          match_id: 'match-to-reject',
          status: 'rejected'
        },
        error: null
      } as any)

      const { data, error } = await reportMatchNotMe('match-to-reject')

      expect(error).toBeNull()
      expect(supabase.rpc).toHaveBeenCalledWith('report_match_not_me', {
        p_match_id: 'match-to-reject'
      })
      expect(data?.success).toBe(true)
      expect(data?.match_id).toBe('match-to-reject')
      expect(data?.status).toBe('rejected')
    })

    it('returns error when RPC fails on unauthorized match rejection', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Match match-other not found or not owned by user')
      } as any)

      const { data, error } = await reportMatchNotMe('match-other')

      expect(data).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('not owned by user')
    })
  })

  describe('downloadBatchPhotos (Sequential Batch Engine)', () => {
    it('downloads all photos and reports completion progress', async () => {
      // Mock get_photo_download_access for two photos
      vi.mocked(supabase.rpc)
        .mockResolvedValueOnce({
          data: { photo_id: 'batch-p1', storage_path: 'originals/e1/p1.jpg', allowed: true },
          error: null
        } as any)
        .mockResolvedValueOnce({
          data: { photo_id: 'batch-p2', storage_path: 'originals/e1/p2.jpg', allowed: true },
          error: null
        } as any)

      vi.mocked(getSignedDownloadUrl)
        .mockResolvedValueOnce({ url: 'https://test.storage/p1.jpg', error: null })
        .mockResolvedValueOnce({ url: 'https://test.storage/p2.jpg', error: null })

      const onProgress = vi.fn()
      const result = await downloadBatchPhotos(['batch-p1', 'batch-p2'], onProgress)

      expect(result.successful).toBe(2)
      expect(result.failed).toBe(0)
      expect(onProgress).toHaveBeenCalledWith(1, 2)
      expect(onProgress).toHaveBeenCalledWith(2, 2)
    })

    it('tracks failed photo downloads without halting the batch', async () => {
      vi.mocked(supabase.rpc)
        .mockResolvedValueOnce({
          data: { photo_id: 'good-p', storage_path: 'originals/e1/good.jpg', allowed: true },
          error: null
        } as any)
        .mockResolvedValueOnce({
          data: { photo_id: 'bad-p', storage_path: null, allowed: false, error: 'Denied' },
          error: null
        } as any)

      vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
        url: 'https://test.storage/good.jpg',
        error: null
      })

      const result = await downloadBatchPhotos(['good-p', 'bad-p'])

      expect(result.successful).toBe(1)
      expect(result.failed).toBe(1)
    })
  })

  describe('submitGuestInquiry (Missing Photo Feedback Pipeline)', () => {
    it('submits inquiry via submit_guest_inquiry RPC', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          inquiry_id: 'inq-123',
          event_id: 'event-1',
          inquiry_type: 'missing_photo'
        },
        error: null
      } as any)

      const { data, error } = await submitGuestInquiry(
        'event-1',
        'missing_photo',
        'Looking for group photo at stage'
      )

      expect(error).toBeNull()
      expect(supabase.rpc).toHaveBeenCalledWith('submit_guest_inquiry', {
        p_event_id: 'event-1',
        p_inquiry_type: 'missing_photo',
        p_message: 'Looking for group photo at stage'
      })
      expect(data?.success).toBe(true)
      expect(data?.inquiry_id).toBe('inq-123')
    })
  })
})
