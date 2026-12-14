import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  isSupportedImageExtension,
  getBatchSignedUploadUrls,
  runUploadBatch,
  SUPPORTED_IMAGE_EXTENSIONS
} from '../lib/upload'
import { supabase } from '../lib/supabase'
import type { Photo, Job, SignedUploadUrlResult } from '../types/database'

describe('Photos & Jobs Data Models & Upload Pipeline (Day 9 / C-SEC-04 / C-PERF-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('TypeScript Models & Schema Types', () => {
    it('instantiates valid Photo model adhering to DATA.md spec', () => {
      const mockPhoto: Photo = {
        id: '11111111-2222-3333-4444-555555555555',
        event_id: 'e0000000-0000-0000-0000-000000000001',
        storage_path: 'originals/e0000000-0000-0000-0000-000000000001/11111111-2222-3333-4444-555555555555.jpg',
        thumbnail_path: 'thumbs/e0000000-0000-0000-0000-000000000001/11111111-2222-3333-4444-555555555555.webp',
        sha256_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        width: 1920,
        height: 1080,
        processing_status: 'uploaded',
        created_at: '2026-10-29T12:00:00Z'
      }

      expect(mockPhoto.id).toBeDefined()
      expect(mockPhoto.processing_status).toBe('uploaded')
      expect(mockPhoto.sha256_hash).toHaveLength(64)
      expect(mockPhoto.storage_path).toContain('originals/')
    })

    it('instantiates valid Job model adhering to DATA.md spec', () => {
      const mockJob: Job = {
        id: 'j0000000-0000-0000-0000-000000000001',
        event_id: 'e0000000-0000-0000-0000-000000000001',
        type: 'detect',
        status: 'queued',
        payload: { photo_id: '11111111-2222-3333-4444-555555555555' },
        attempts: 0,
        run_after: '2026-10-29T12:00:00Z',
        started_at: null,
        finished_at: null,
        error: null,
        created_at: '2026-10-29T12:00:00Z'
      }

      expect(mockJob.type).toBe('detect')
      expect(mockJob.status).toBe('queued')
      expect(mockJob.payload.photo_id).toBe('11111111-2222-3333-4444-555555555555')
    })
  })

  describe('File Extension Validation', () => {
    it('supports jpg, jpeg, png, webp, HEIC/HEIF, and Camera RAW extensions', () => {
      expect(SUPPORTED_IMAGE_EXTENSIONS).toEqual([
        'jpg',
        'jpeg',
        'png',
        'webp',
        'heic',
        'heif',
        'cr2',
        'cr3',
        'nef',
        'arw',
        'dng',
        'raf',
        'orf',
        'rw2',
        'pef',
        'srw'
      ])
      expect(isSupportedImageExtension('photo.jpg')).toBe(true)
      expect(isSupportedImageExtension('photo.JPEG')).toBe(true)
      expect(isSupportedImageExtension('image.png')).toBe(true)
      expect(isSupportedImageExtension('graphic.webp')).toBe(true)
      expect(isSupportedImageExtension('IMG_1234.HEIC')).toBe(true)
      expect(isSupportedImageExtension('DSC_0001.NEF')).toBe(true)
    })

    it('rejects unsupported extensions', () => {
      expect(isSupportedImageExtension('script.exe')).toBe(false)
      expect(isSupportedImageExtension('document.pdf')).toBe(false)
      expect(isSupportedImageExtension('vector.svg')).toBe(false)
      expect(isSupportedImageExtension('noextension')).toBe(false)
    })
  })

  describe('Batch Signed Upload URLs RPC Wrapper', () => {
    it('validates input arguments before calling RPC', async () => {
      const res1 = await getBatchSignedUploadUrls('', ['test.jpg'])
      expect(res1.error?.message).toContain('Event ID is required')

      const res2 = await getBatchSignedUploadUrls('event-1', [])
      expect(res2.error?.message).toContain('Filenames array cannot be empty')

      const res3 = await getBatchSignedUploadUrls('event-1', ['bad.exe'])
      expect(res3.error?.message).toContain('Unsupported file extension')
    })

    it('rejects batch size exceeding 500 files', async () => {
      const excessiveFiles = Array.from({ length: 501 }, (_, i) => `photo_${i}.jpg`)
      const res = await getBatchSignedUploadUrls('event-1', excessiveFiles)
      expect(res.error?.message).toContain('Batch size exceeds maximum limit of 500')
    })

    it('successfully calls supabase RPC and qualifies relative signed URLs', async () => {
      const mockRpcResponse: SignedUploadUrlResult[] = [
        {
          photo_id: 'p1',
          filename: 'photo1.jpg',
          storage_path: 'originals/event-1/p1.jpg',
          signed_url: '/storage/v1/object/upload/sign/originals/event-1/p1.jpg?token=mocktoken1'
        },
        {
          photo_id: 'p2',
          filename: 'photo2.png',
          storage_path: 'originals/event-1/p2.png',
          signed_url: '/storage/v1/object/upload/sign/originals/event-1/p2.png?token=mocktoken2'
        }
      ]

      const rpcSpy = vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockRpcResponse,
        error: null
      } as any)

      const { urls, error } = await getBatchSignedUploadUrls('event-1', ['photo1.jpg', 'photo2.png'])

      expect(error).toBeNull()
      expect(urls).toHaveLength(2)
      expect(urls[0]?.photo_id).toBe('p1')
      expect(urls[0]?.filename).toBe('photo1.jpg')
      expect(urls[0]?.signed_url).toContain('/storage/v1/object/upload/sign/originals/event-1/p1.jpg?token=mocktoken1')

      expect(rpcSpy).toHaveBeenCalledWith('get_signed_upload_urls', {
        p_event_id: 'event-1',
        p_filenames: ['photo1.jpg', 'photo2.png']
      })
    })

    it('returns error when supabase RPC returns error', async () => {
      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: new Error('Not authorized: only event owner can request upload URLs')
      } as any)

      const { urls, error } = await getBatchSignedUploadUrls('event-1', ['photo1.jpg'])
      expect(urls).toHaveLength(0)
      expect(error?.message).toContain('Not authorized: only event owner can request upload URLs')
    })
  })

  describe('C-PERF-01: Concurrency Cap (Max 4 simultaneous uploads)', () => {
    it('executes tasks respecting max concurrency cap of 4', async () => {
      let activeCount = 0
      let maxSeenActive = 0

      const items = [1, 2, 3, 4, 5, 6, 7, 8]
      const results = await runUploadBatch(
        items,
        async (item) => {
          activeCount++
          if (activeCount > maxSeenActive) maxSeenActive = activeCount
          await new Promise((resolve) => setTimeout(resolve, 10))
          activeCount--
          return item * 2
        },
        4
      )

      expect(results).toEqual([2, 4, 6, 8, 10, 12, 14, 16])
      expect(maxSeenActive).toBeLessThanOrEqual(4)
    })

    it('clamps user-requested concurrency to 4 even if higher value is passed', async () => {
      let activeCount = 0
      let maxSeenActive = 0

      const items = [1, 2, 3, 4, 5, 6]
      await runUploadBatch(
        items,
        async (item) => {
          activeCount++
          if (activeCount > maxSeenActive) maxSeenActive = activeCount
          await new Promise((resolve) => setTimeout(resolve, 10))
          activeCount--
          return item
        },
        10 // requested 10, should be clamped to 4
      )

      expect(maxSeenActive).toBeLessThanOrEqual(4)
    })
  })
})
