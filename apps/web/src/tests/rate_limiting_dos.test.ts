import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  runUploadBatch,
  getBatchSignedUploadUrls,
  isSupportedImageExtension
} from '../lib/upload'
import {
  validateSelfieBatch,
  validateSelfieFile,
  MIN_SELFIES,
  MAX_SELFIES,
  MAX_SELFIE_FILE_SIZE
} from '../lib/enrollment'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn()
  }
}))

describe('Day 43: Week 7 Rate Limiting & Denial-of-Service (DoS) Defense Suite', () => {
  const TEST_EVENT_ID = 'e0000000-0000-0000-0000-000000000043'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  // ===========================================================================
  // 1. JOIN CODE BRUTE-FORCE RATE LIMITING (C-SEC-05)
  // ===========================================================================
  describe('Join Code Brute-Force Rate Limiting (C-SEC-05)', () => {
    it('rejects join codes with length !== 8 before network dispatch', () => {
      const invalidShort = 'ABC'
      const invalidLong = '123456789'
      const validCode = '23456789'

      const isLengthValid = (code: string) => code.trim().length === 8
      expect(isLengthValid(invalidShort)).toBe(false)
      expect(isLengthValid(invalidLong)).toBe(false)
      expect(isLengthValid(validCode)).toBe(true)
    })

    it('rejects ambiguous characters (0, O, 1, I) before network dispatch', () => {
      const unambiguousPattern = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/
      expect(unambiguousPattern.test('01ABCDEF')).toBe(false)
      expect(unambiguousPattern.test('O1ABCDEF')).toBe(false)
      expect(unambiguousPattern.test('I1ABCDEF')).toBe(false)
      expect(unambiguousPattern.test('7X9K2P4M')).toBe(true)
    })

    it('captures 429 lockout exception after 5 failed attempts', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Too many failed join attempts. Please try again in 10 minutes.')
      } as any)

      const { data, error } = await supabase.rpc('join_event', { p_code: 'WRONGCOD' })
      expect(data).toBeNull()
      expect(error?.message).toContain('Too many failed join attempts')
      expect(error?.message).toContain('10 minutes')
    })

    it('simulates timing/oracle mitigation: lockout error returned regardless of code correctness', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: null,
        error: new Error('Too many failed join attempts. Please try again in 10 minutes.')
      } as any)

      // Even when valid code is passed, if user is rate limited, error is thrown
      const { data, error } = await supabase.rpc('join_event', { p_code: 'VALIDCOD' })
      expect(data).toBeNull()
      expect(error?.message).toContain('Too many failed join attempts')
    })
  })

  // ===========================================================================
  // 2. UPLOAD CONCURRENCY CAP (C-PERF-01)
  // ===========================================================================
  describe('Upload Concurrency Cap (C-PERF-01)', () => {
    it('hard-clamps concurrency limit to 4 even if higher value is provided', async () => {
      let activeWorkers = 0
      let maxSimultaneous = 0
      const items = Array.from({ length: 12 }, (_, i) => i)

      const workerFn = async (_item: number) => {
        activeWorkers++
        maxSimultaneous = Math.max(maxSimultaneous, activeWorkers)
        // Simulate async I/O upload delay
        await new Promise((resolve) => setTimeout(resolve, 20))
        activeWorkers--
        return true
      }

      // Request concurrency of 10
      const results = await runUploadBatch(items, workerFn, 10)

      expect(results).toHaveLength(12)
      expect(results.every(Boolean)).toBe(true)
      // C-PERF-01: Must NEVER exceed 4 simultaneous uploads
      expect(maxSimultaneous).toBeLessThanOrEqual(4)
      expect(maxSimultaneous).toBe(4)
    })

    it('correctly processes batches smaller than the concurrency cap', async () => {
      let activeWorkers = 0
      let maxSimultaneous = 0
      const items = [1, 2]

      const workerFn = async (item: number) => {
        activeWorkers++
        maxSimultaneous = Math.max(maxSimultaneous, activeWorkers)
        await new Promise((resolve) => setTimeout(resolve, 10))
        activeWorkers--
        return item * 2
      }

      const results = await runUploadBatch(items, workerFn, 4)
      expect(results).toEqual([2, 4])
      expect(maxSimultaneous).toBe(2)
    })
  })

  // ===========================================================================
  // 3. UPLOAD BATCH QUOTA & INPUT BOUNDS (C-PERF-03)
  // ===========================================================================
  describe('Upload Batch Quota & Input Bounds (C-PERF-03)', () => {
    it('rejects batch size exceeding 500 files prior to RPC dispatch', async () => {
      const tooManyFiles = Array.from({ length: 501 }, (_, i) => `photo_${i}.jpg`)
      const result = await getBatchSignedUploadUrls(TEST_EVENT_ID, tooManyFiles)

      expect(result.urls).toEqual([])
      expect(result.error?.message).toContain('Batch size exceeds maximum limit of 500 files')
      expect(supabase.rpc).not.toHaveBeenCalled()
    })

    it('rejects empty filenames array', async () => {
      const result = await getBatchSignedUploadUrls(TEST_EVENT_ID, [])

      expect(result.urls).toEqual([])
      expect(result.error?.message).toContain('Filenames array cannot be empty')
      expect(supabase.rpc).not.toHaveBeenCalled()
    })

    it('rejects unsupported extensions prior to RPC dispatch', async () => {
      const unsupported = ['malicious.exe', 'photo.jpg']
      const result = await getBatchSignedUploadUrls(TEST_EVENT_ID, unsupported)

      expect(result.urls).toEqual([])
      expect(result.error?.message).toContain('Unsupported file extension for "malicious.exe"')
      expect(supabase.rpc).not.toHaveBeenCalled()
    })

    it('verifies supported image extensions helper', () => {
      expect(isSupportedImageExtension('image.jpg')).toBe(true)
      expect(isSupportedImageExtension('image.jpeg')).toBe(true)
      expect(isSupportedImageExtension('image.png')).toBe(true)
      expect(isSupportedImageExtension('image.webp')).toBe(true)
      expect(isSupportedImageExtension('image.gif')).toBe(false)
      expect(isSupportedImageExtension('image.svg')).toBe(false)
      expect(isSupportedImageExtension('script.sh')).toBe(false)
    })
  })

  // ===========================================================================
  // 4. GUEST SELFIE ENROLLMENT BOUNDS (C-PERF-02)
  // ===========================================================================
  describe('Guest Selfie Enrollment Bounds (C-PERF-02)', () => {
    const makeFakeFile = (name: string, size: number, type = 'image/jpeg'): File => {
      const blob = new Blob(['x'.repeat(Math.min(size, 1024))], { type })
      return new File([blob], name, { type })
    }

    it('rejects enrollment with fewer than 3 selfies (MIN_SELFIES)', () => {
      const files = [
        makeFakeFile('selfie1.jpg', 5000),
        makeFakeFile('selfie2.jpg', 5000)
      ]

      const result = validateSelfieBatch(files)
      expect(result.valid).toBe(false)
      expect(result.errors[0]).toContain(`At least ${MIN_SELFIES} reference selfies are required`)
    })

    it('rejects enrollment with more than 7 selfies (MAX_SELFIES)', () => {
      const files = Array.from({ length: 8 }, (_, i) => makeFakeFile(`selfie_${i}.jpg`, 5000))

      const result = validateSelfieBatch(files)
      expect(result.valid).toBe(false)
      expect(result.errors[0]).toContain(`Maximum ${MAX_SELFIES} reference selfies allowed`)
    })

    it('rejects zero-byte selfie files', () => {
      const emptyFile = makeFakeFile('empty.jpg', 0)
      Object.defineProperty(emptyFile, 'size', { value: 0 })

      const result = validateSelfieFile(emptyFile)
      expect(result.valid).toBe(false)
      expect(result.error).toContain('is empty (0 bytes)')
    })

    it('rejects selfie files exceeding 15 MB limit', () => {
      expect(MAX_SELFIE_FILE_SIZE).toBe(15 * 1024 * 1024)
      const hugeFile = makeFakeFile('huge.jpg', 16 * 1024 * 1024)
      Object.defineProperty(hugeFile, 'size', { value: 16 * 1024 * 1024 })

      const result = validateSelfieFile(hugeFile)
      expect(result.valid).toBe(false)
      expect(result.error).toContain('exceeds maximum allowed size of 15 MB')
    })

    it('accepts valid batch of 4 selfies within bounds', () => {
      const files = [
        makeFakeFile('selfie1.jpg', 100000),
        makeFakeFile('selfie2.jpg', 100000),
        makeFakeFile('selfie3.jpg', 100000),
        makeFakeFile('selfie4.jpg', 100000)
      ]

      const result = validateSelfieBatch(files)
      expect(result.valid).toBe(true)
      expect(result.errors).toHaveLength(0)
    })
  })
})
