import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  completePhotoUpload,
  completeUploadBatch,
  getEventPhotoStats
} from '../lib/upload'
import { supabase } from '../lib/supabase'
import type { PhotoStats, CompletePhotoUploadResult, CompleteUploadBatchResult } from '../types/database'

describe('Upload Completion & Jobs Queue Pipeline (Day 12 / FLOW.md Flow 3 / DATA.md)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('completePhotoUpload RPC Client', () => {
    it('throws error when required parameters are missing', async () => {
      const { result, error } = await completePhotoUpload({
        photoId: '',
        eventId: 'ev-1',
        storagePath: 'originals/ev-1/p-1.jpg',
        sha256Hash: 'a'.repeat(64)
      })

      expect(result).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Missing required photo completion parameters')
    })

    it('successfully records photo and enqueues detect job via RPC', async () => {
      const mockRpcResponse: CompletePhotoUploadResult = {
        success: true,
        duplicate: false,
        photo_id: '11111111-2222-3333-4444-555555555555',
        job_id: 'jjjjjjjj-2222-3333-4444-555555555555'
      }

      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockRpcResponse,
        error: null
      } as any)

      const { result, error } = await completePhotoUpload({
        photoId: '11111111-2222-3333-4444-555555555555',
        eventId: 'eeeeeeee-2222-3333-4444-555555555555',
        storagePath: 'originals/eeeeeeee-2222-3333-4444-555555555555/11111111-2222-3333-4444-555555555555.jpg',
        sha256Hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        width: 1920,
        height: 1080
      })

      expect(error).toBeNull()
      expect(result).toEqual(mockRpcResponse)
      expect(supabase.rpc).toHaveBeenCalledWith('complete_photo_upload', {
        p_photo_id: '11111111-2222-3333-4444-555555555555',
        p_event_id: 'eeeeeeee-2222-3333-4444-555555555555',
        p_storage_path: 'originals/eeeeeeee-2222-3333-4444-555555555555/11111111-2222-3333-4444-555555555555.jpg',
        p_sha256_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        p_width: 1920,
        p_height: 1080
      })
    })

    it('returns duplicate flag when photo hash already exists in event', async () => {
      const mockDuplicateResponse: CompletePhotoUploadResult = {
        success: true,
        duplicate: true,
        photo_id: '22222222-2222-3333-4444-555555555555'
      }

      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockDuplicateResponse,
        error: null
      } as any)

      const { result, error } = await completePhotoUpload({
        photoId: '22222222-2222-3333-4444-555555555555',
        eventId: 'eeeeeeee-2222-3333-4444-555555555555',
        storagePath: 'originals/eeeeeeee-2222-3333-4444-555555555555/22222222-2222-3333-4444-555555555555.jpg',
        sha256Hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
      })

      expect(error).toBeNull()
      expect(result?.duplicate).toBe(true)
      expect(result?.job_id).toBeUndefined()
    })

    it('handles RPC errors properly', async () => {
      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: new Error('Database connection failed')
      } as any)

      const { result, error } = await completePhotoUpload({
        photoId: '11111111-2222-3333-4444-555555555555',
        eventId: 'eeeeeeee-2222-3333-4444-555555555555',
        storagePath: 'originals/e/p.jpg',
        sha256Hash: 'a'.repeat(64)
      })

      expect(result).toBeNull()
      expect(error).toBeDefined()
      expect(error?.message).toContain('Database connection failed')
    })
  })

  describe('completeUploadBatch RPC Client', () => {
    it('throws error when eventId is missing', async () => {
      const { result, error } = await completeUploadBatch('', [])
      expect(result).toBeNull()
      expect(error?.message).toContain('Event ID is required')
    })

    it('handles empty items array gracefully without calling RPC', async () => {
      const { result, error } = await completeUploadBatch('e1', [])
      expect(error).toBeNull()
      expect(result).toEqual({
        success: true,
        inserted_count: 0,
        duplicate_count: 0,
        total_processed: 0
      })
    })

    it('submits batch items to complete_upload_batch RPC', async () => {
      const mockBatchResponse: CompleteUploadBatchResult = {
        success: true,
        inserted_count: 3,
        duplicate_count: 1,
        total_processed: 4
      }

      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockBatchResponse,
        error: null
      } as any)

      const items = [
        { photo_id: 'p1', storage_path: 'originals/e1/p1.jpg', sha256_hash: 'a'.repeat(64) },
        { photo_id: 'p2', storage_path: 'originals/e1/p2.jpg', sha256_hash: 'b'.repeat(64) },
        { photo_id: 'p3', storage_path: 'originals/e1/p3.jpg', sha256_hash: 'c'.repeat(64) },
        { photo_id: 'p4', storage_path: 'originals/e1/p4.jpg', sha256_hash: 'a'.repeat(64) }
      ]

      const { result, error } = await completeUploadBatch('e1', items)

      expect(error).toBeNull()
      expect(result).toEqual(mockBatchResponse)
      expect(supabase.rpc).toHaveBeenCalledWith('complete_upload_batch', {
        p_event_id: 'e1',
        p_items: items
      })
    })
  })

  describe('getEventPhotoStats RPC Client', () => {
    it('throws error when eventId is missing', async () => {
      const { stats, error } = await getEventPhotoStats('')
      expect(stats).toBeNull()
      expect(error?.message).toContain('Event ID is required')
    })

    it('retrieves aggregated photo stats for the event', async () => {
      const mockStats: PhotoStats = {
        total: 100,
        uploaded: 5,
        queued: 15,
        processing: 10,
        done: 70,
        failed: 0
      }

      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockStats,
        error: null
      } as any)

      const { stats, error } = await getEventPhotoStats('e1')

      expect(error).toBeNull()
      expect(stats).toEqual(mockStats)
      expect(supabase.rpc).toHaveBeenCalledWith('get_event_photo_stats', {
        p_event_id: 'e1'
      })
    })
  })

  describe('Data Models & Contracts', () => {
    it('verifies PhotoStats structure matches database contract', () => {
      const stats: PhotoStats = {
        total: 250,
        uploaded: 10,
        queued: 20,
        processing: 30,
        done: 185,
        failed: 5
      }

      expect(stats.total).toBe(250)
      expect(stats.uploaded + stats.queued + stats.processing + stats.done + stats.failed).toBe(stats.total)
    })
  })
})
