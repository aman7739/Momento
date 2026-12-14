import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  validateSelfieFile,
  validateSelfieBatch,
  uploadSelfieFiles,
  recordConsentAndEnroll,
  getGuestEnrollmentStatus,
  MIN_SELFIES,
  MAX_SELFIES,
  MAX_SELFIE_FILE_SIZE,
  DEFAULT_NOTICE_VERSION
} from '../lib/enrollment'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn()
    },
    rpc: vi.fn(),
    from: vi.fn()
  }
}))

describe('Day 22: Guest Selfie Enrollment Pipeline', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Client-Side Validation Constraints (C-PERF-02 & C-PERF-03)', () => {
    it('accepts valid JPEG, PNG, WebP, and HEIC selfie files under 15MB', () => {
      const validJpg = new File(['fake-jpg-content'], 'selfie1.jpg', { type: 'image/jpeg' })
      const validPng = new File(['fake-png-content'], 'selfie2.png', { type: 'image/png' })
      const validWebp = new File(['fake-webp-content'], 'selfie3.webp', { type: 'image/webp' })
      const validHeic = new File(['fake-heic-content'], 'selfie4.HEIC', { type: 'image/heic' })

      expect(validateSelfieFile(validJpg)).toEqual({ valid: true, error: null })
      expect(validateSelfieFile(validPng)).toEqual({ valid: true, error: null })
      expect(validateSelfieFile(validWebp)).toEqual({ valid: true, error: null })
      expect(validateSelfieFile(validHeic)).toEqual({ valid: true, error: null })
    })

    it('rejects zero-byte selfie files', () => {
      const emptyFile = new File([], 'empty_selfie.jpg', { type: 'image/jpeg' })
      const res = validateSelfieFile(emptyFile)

      expect(res.valid).toBe(false)
      expect(res.error).toContain('is empty (0 bytes)')
    })

    it('rejects selfie files exceeding the 15MB size limit', () => {
      const oversizedBlob = new Uint8Array(MAX_SELFIE_FILE_SIZE + 1024)
      const oversizedFile = new File([oversizedBlob], 'huge_selfie.jpg', { type: 'image/jpeg' })
      const res = validateSelfieFile(oversizedFile)

      expect(res.valid).toBe(false)
      expect(res.error).toContain('exceeds maximum allowed size of 15 MB')
    })

    it('rejects non-image formats (PDF, TXT, MP4, EXE)', () => {
      const pdfFile = new File(['pdf-data'], 'document.pdf', { type: 'application/pdf' })
      const exeFile = new File(['binary'], 'virus.exe', { type: 'application/x-msdownload' })

      expect(validateSelfieFile(pdfFile).valid).toBe(false)
      expect(validateSelfieFile(exeFile).valid).toBe(false)
    })

    it('enforces C-PERF-02 bounds: rejects fewer than 3 selfies', () => {
      const f1 = new File(['img1'], 's1.jpg', { type: 'image/jpeg' })
      const f2 = new File(['img2'], 's2.jpg', { type: 'image/jpeg' })

      const batch = validateSelfieBatch([f1, f2])
      expect(batch.valid).toBe(false)
      expect(batch.errors.some((e) => e.includes(`At least ${MIN_SELFIES}`))).toBe(true)
    })

    it('enforces C-PERF-02 bounds: rejects more than 7 selfies', () => {
      const files: File[] = []
      for (let i = 0; i < 8; i++) {
        files.push(new File([`img${i}`], `s${i}.jpg`, { type: 'image/jpeg' }))
      }

      const batch = validateSelfieBatch(files)
      expect(batch.valid).toBe(false)
      expect(batch.errors.some((e) => e.includes(`Maximum ${MAX_SELFIES}`))).toBe(true)
    })

    it('accepts valid batch between 3 and 7 selfies', () => {
      const files: File[] = [
        new File(['img1'], 'frontal.jpg', { type: 'image/jpeg' }),
        new File(['img2'], 'left_angle.jpg', { type: 'image/jpeg' }),
        new File(['img3'], 'right_angle.jpg', { type: 'image/jpeg' })
      ]

      const batch = validateSelfieBatch(files)
      expect(batch.valid).toBe(true)
      expect(batch.errors.length).toBe(0)
    })
  })

  describe('Storage Upload to Private Selfies Bucket', () => {
    it('uploads selfies following the {event_id}/{user_id}/{index}.{ext} path convention', async () => {
      const mockUpload = vi.fn().mockImplementation((path: string) => ({
        data: { path },
        error: null
      }))

      vi.mocked(supabase.storage.from).mockReturnValue({
        upload: mockUpload
      } as any)

      const files = [
        new File(['data1'], 'selfie1.jpg', { type: 'image/jpeg' }),
        new File(['data2'], 'selfie2.png', { type: 'image/png' }),
        new File(['data3'], 'selfie3.webp', { type: 'image/webp' })
      ]

      const eventId = '11111111-1111-1111-1111-111111111111'
      const userId = '22222222-2222-2222-2222-222222222222'

      const progressCalls: number[] = []
      const { paths, error } = await uploadSelfieFiles(eventId, userId, files, (curr) => {
        progressCalls.push(curr)
      })

      expect(error).toBeNull()
      expect(paths).toEqual([
        `${eventId}/${userId}/1.jpg`,
        `${eventId}/${userId}/2.png`,
        `${eventId}/${userId}/3.webp`
      ])
      expect(progressCalls).toEqual([1, 2, 3])
      expect(mockUpload).toHaveBeenCalledTimes(3)
    })

    it('returns error if missing eventId or userId', async () => {
      const files = [
        new File(['d1'], 's1.jpg', { type: 'image/jpeg' }),
        new File(['d2'], 's2.jpg', { type: 'image/jpeg' }),
        new File(['d3'], 's3.jpg', { type: 'image/jpeg' })
      ]

      const res = await uploadSelfieFiles('', 'user-1', files)
      expect(res.error).not.toBeNull()
      expect(res.error?.message).toContain('Event ID and User ID are required')
    })
  })

  describe('DPDP Consent & Enrollment RPC (C-PRIV-01 & C-PRIV-04)', () => {
    it('invokes record_consent_and_enroll RPC with notice_version "1.0" and selfie paths', async () => {
      const mockResult = {
        enrollment_id: 'enr-uuid-1234',
        event_id: 'ev-uuid-5678',
        user_id: 'usr-uuid-9999',
        job_id: 'job-uuid-0001',
        status: 'pending',
        selfie_count: 3,
        notice_version: '1.0'
      }

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: mockResult,
        error: null
      } as any)

      const eventId = 'ev-uuid-5678'
      const selfiePaths = [
        `${eventId}/usr-uuid-9999/1.jpg`,
        `${eventId}/usr-uuid-9999/2.jpg`,
        `${eventId}/usr-uuid-9999/3.jpg`
      ]

      const { data, error } = await recordConsentAndEnroll({
        eventId,
        noticeVersion: DEFAULT_NOTICE_VERSION,
        selfiePaths
      })

      expect(error).toBeNull()
      expect(data).toEqual(mockResult)
      expect(supabase.rpc).toHaveBeenCalledWith('record_consent_and_enroll', {
        p_event_id: eventId,
        p_notice_version: '1.0',
        p_selfie_paths: selfiePaths
      })
    })

    it('rejects enrollment submission if selfiePaths array has fewer than 3 items', async () => {
      const res = await recordConsentAndEnroll({
        eventId: 'event-uuid-1',
        selfiePaths: ['path1.jpg', 'path2.jpg']
      })

      expect(res.data).toBeNull()
      expect(res.error).not.toBeNull()
      expect(res.error?.message).toContain('requires between 3 and 7 uploaded selfies')
      expect(supabase.rpc).not.toHaveBeenCalled()
    })

    it('fetches guest enrollment status via get_guest_enrollment_status RPC', async () => {
      const mockStatus = {
        event_id: 'ev-1',
        user_id: 'usr-1',
        has_consent: true,
        notice_version: '1.0',
        consented_at: '2026-10-30T12:00:00Z',
        withdrawn_at: null,
        enrollment_id: 'enr-1',
        status: 'pending',
        created_at: '2026-10-30T12:00:00Z'
      }

      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: mockStatus,
        error: null
      } as any)

      const { data, error } = await getGuestEnrollmentStatus('ev-1')

      expect(error).toBeNull()
      expect(data).toEqual(mockStatus)
      expect(supabase.rpc).toHaveBeenCalledWith('get_guest_enrollment_status', {
        p_event_id: 'ev-1'
      })
    })
  })
})
