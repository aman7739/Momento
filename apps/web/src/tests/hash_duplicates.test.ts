import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  bufferToHex,
  computeFileSHA256,
  computeBatchSHA256,
  checkExistingEventHashes
} from '../lib/hash'
import { supabase } from '../lib/supabase'

describe('Browser SHA-256 Hashing & Duplicate Detection (Day 11 / FM-007)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('bufferToHex', () => {
    it('converts byte array to lowercase padded hex string', () => {
      const buffer = new Uint8Array([0, 15, 16, 255]).buffer
      expect(bufferToHex(buffer)).toBe('000f10ff')
    })
  })

  describe('computeFileSHA256', () => {
    it('computes known SHA-256 for empty content', async () => {
      const emptyFile = new File([], 'empty.txt', { type: 'text/plain' })
      const hash = await computeFileSHA256(emptyFile)
      expect(hash).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
      expect(hash).toHaveLength(64)
    })

    it('computes identical hashes for identical file contents regardless of filename', async () => {
      const fileA = new File(['wedding_reception_photo_data_123'], 'photo_a.jpg', {
        type: 'image/jpeg'
      })
      const fileB = new File(['wedding_reception_photo_data_123'], 'copy_of_photo_a.jpg', {
        type: 'image/jpeg'
      })

      const hashA = await computeFileSHA256(fileA)
      const hashB = await computeFileSHA256(fileB)

      expect(hashA).toBe(hashB)
      expect(hashA).toMatch(/^[0-9a-f]{64}$/)
    })

    it('computes different hashes for different file contents', async () => {
      const file1 = new File(['content_1'], 'img1.png', { type: 'image/png' })
      const file2 = new File(['content_2'], 'img2.png', { type: 'image/png' })

      const hash1 = await computeFileSHA256(file1)
      const hash2 = await computeFileSHA256(file2)

      expect(hash1).not.toBe(hash2)
    })
  })

  describe('computeBatchSHA256', () => {
    it('computes hashes for multiple files concurrently and triggers progress callback', async () => {
      const files = [
        new File(['batch_1'], 'f1.jpg', { type: 'image/jpeg' }),
        new File(['batch_2'], 'f2.jpg', { type: 'image/jpeg' }),
        new File(['batch_3'], 'f3.jpg', { type: 'image/jpeg' })
      ]

      const progressSteps: [number, number][] = []
      const results = await computeBatchSHA256(files, 2, (completed, total) => {
        progressSteps.push([completed, total])
      })

      expect(results).toHaveLength(3)
      expect(results[0]?.hash).toMatch(/^[0-9a-f]{64}$/)
      expect(results[1]?.hash).toMatch(/^[0-9a-f]{64}$/)
      expect(results[2]?.hash).toMatch(/^[0-9a-f]{64}$/)
      expect(progressSteps).toHaveLength(3)
      expect(progressSteps[progressSteps.length - 1]).toEqual([3, 3])
    })
  })

  describe('checkExistingEventHashes', () => {
    it('returns empty set if hashes array is empty', async () => {
      const { existingHashes, error } = await checkExistingEventHashes('event-1', [])
      expect(error).toBeNull()
      expect(existingHashes.size).toBe(0)
    })

    it('throws error if eventId is missing', async () => {
      const { existingHashes, error } = await checkExistingEventHashes('', ['abc'])
      expect(existingHashes.size).toBe(0)
      expect(error?.message).toContain('Event ID is required')
    })

    it('calls check_existing_hashes RPC and returns matching existing hashes', async () => {
      const mockExisting = [
        { sha256_hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' }
      ]

      const rpcSpy = vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: mockExisting,
        error: null
      } as any)

      const hashes = [
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        '1111111111111111111111111111111111111111111111111111111111111111'
      ]

      const { existingHashes, error } = await checkExistingEventHashes('event-123', hashes)

      expect(error).toBeNull()
      expect(existingHashes.size).toBe(1)
      expect(
        existingHashes.has('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
      ).toBe(true)
      expect(
        existingHashes.has('1111111111111111111111111111111111111111111111111111111111111111')
      ).toBe(false)

      expect(rpcSpy).toHaveBeenCalledWith('check_existing_hashes', {
        p_event_id: 'event-123',
        p_hashes: hashes
      })
    })

    it('falls back to querying photos table if RPC fails', async () => {
      vi.spyOn(supabase, 'rpc').mockResolvedValueOnce({
        data: null,
        error: new Error('RPC function not found')
      } as any)

      const fromSpy = vi.spyOn(supabase, 'from').mockReturnValueOnce({
        select: vi.fn().mockReturnValueOnce({
          eq: vi.fn().mockReturnValueOnce({
            in: vi.fn().mockResolvedValueOnce({
              data: [{ sha256_hash: 'found_hash_1' }],
              error: null
            })
          })
        })
      } as any)

      const { existingHashes, error } = await checkExistingEventHashes('event-123', ['found_hash_1', 'new_hash_2'])

      expect(error).toBeNull()
      expect(existingHashes.has('found_hash_1')).toBe(true)
      expect(existingHashes.has('new_hash_2')).toBe(false)
      expect(fromSpy).toHaveBeenCalledWith('photos')
    })
  })
})
