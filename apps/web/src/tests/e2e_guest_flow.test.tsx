// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup } from '@testing-library/react'
import {
  validateSelfieBatch,
  recordConsentAndEnroll,
  DEFAULT_NOTICE_VERSION
} from '../lib/enrollment'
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

describe('Day 27: Full End-to-End Guest Enrollment & Discovery Flow', () => {
  const TEST_EVENT_ID = 'e0000000-0000-0000-0000-000000000001'
  const TEST_USER_ID = 'u0000000-0000-0000-0000-000000000002'
  const TEST_ENROLLMENT_ID = 'en000000-0000-0000-0000-000000000001'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    cleanup()
  })

  it('executes complete 7-stage guest journey seamlessly with privacy and security enforcement', async () => {
    // -------------------------------------------------------------------------
    // STAGE 1: Consent Acceptance & Selfie Validation (C-PRIV-01 & C-PERF-02)
    // -------------------------------------------------------------------------
    const selfieFiles = [
      new File(['selfie-content-1'], 'selfie1.jpg', { type: 'image/jpeg' }),
      new File(['selfie-content-2'], 'selfie2.jpg', { type: 'image/jpeg' }),
      new File(['selfie-content-3'], 'selfie3.jpg', { type: 'image/jpeg' })
    ]

    const batchValidation = validateSelfieBatch(selfieFiles)
    expect(batchValidation.valid).toBe(true)
    expect(batchValidation.errors).toEqual([])

    // -------------------------------------------------------------------------
    // STAGE 2: Atomic Consent Recording & Enrollment Enqueuing
    // -------------------------------------------------------------------------
    const selfiePaths = [
      `selfies/${TEST_EVENT_ID}/${TEST_USER_ID}/0.jpg`,
      `selfies/${TEST_EVENT_ID}/${TEST_USER_ID}/1.jpg`,
      `selfies/${TEST_EVENT_ID}/${TEST_USER_ID}/2.jpg`
    ]

    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        enrollment_id: TEST_ENROLLMENT_ID,
        event_id: TEST_EVENT_ID,
        user_id: TEST_USER_ID,
        job_id: 'job-enroll-101',
        status: 'pending',
        selfie_count: 3,
        notice_version: DEFAULT_NOTICE_VERSION
      },
      error: null
    } as any)

    const enrollRes = await recordConsentAndEnroll({
      eventId: TEST_EVENT_ID,
      noticeVersion: DEFAULT_NOTICE_VERSION,
      selfiePaths
    })

    expect(enrollRes.error).toBeNull()
    expect(enrollRes.data?.enrollment_id).toBe(TEST_ENROLLMENT_ID)
    expect(enrollRes.data?.notice_version).toBe('1.0')
    expect(supabase.rpc).toHaveBeenCalledWith('record_consent_and_enroll', {
      p_event_id: TEST_EVENT_ID,
      p_notice_version: '1.0',
      p_selfie_paths: selfiePaths
    })

    // -------------------------------------------------------------------------
    // STAGE 3: Discovery Stream Retrieval with Privacy & Security Invariants
    // -------------------------------------------------------------------------
    // Mock server returning 2 matches (1 auto, 1 accepted). Review matches are filtered server-side.
    const mockServerMatches = [
      {
        match_id: 'm-auto-1',
        photo_id: 'p-1',
        storage_path: `originals/${TEST_EVENT_ID}/p1.jpg`,
        thumbnail_path: `thumbs/${TEST_EVENT_ID}/p1.webp`,
        status: 'auto',
        created_at: '2026-10-30T21:00:00Z',
        photo_created_at: '2026-10-30T20:30:00Z',
        width: 1920,
        height: 1080
      },
      {
        match_id: 'm-accepted-2',
        photo_id: 'p-2',
        storage_path: `originals/${TEST_EVENT_ID}/p2.jpg`,
        thumbnail_path: `thumbs/${TEST_EVENT_ID}/p2.webp`,
        status: 'accepted',
        created_at: '2026-10-30T21:05:00Z',
        photo_created_at: '2026-10-30T20:35:00Z',
        width: 1920,
        height: 1080
      }
    ]

    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photos: mockServerMatches,
        next_cursor: null,
        has_more: false,
        total_count: 2
      },
      error: null
    } as any)

    vi.mocked(getSignedDownloadUrl)
      .mockResolvedValueOnce({ url: 'https://test.storage/thumbs/p1.webp', error: null })
      .mockResolvedValueOnce({ url: 'https://test.storage/thumbs/p2.webp', error: null })

    const galleryRes = await fetchMyPhotos(TEST_EVENT_ID)

    expect(galleryRes.error).toBeNull()
    expect(galleryRes.data?.photos).toHaveLength(2)

    // Verify C-SEC-06: Raw embeddings and similarity float values NEVER exposed
    galleryRes.data?.photos.forEach((photo) => {
      expect((photo as any).embedding).toBeUndefined()
      expect((photo as any).similarity).toBeUndefined()
      expect((photo as any).vector).toBeUndefined()
      expect(photo.thumbnail_url).toContain('https://')
      expect(photo.thumbnail_expires_at).toBeDefined()
    })

    // Verify C-SEC-04: Signed URLs created with 900s (15 min) expiry
    expect(getSignedDownloadUrl).toHaveBeenCalledWith(
      STORAGE_BUCKETS.THUMBS,
      `thumbs/${TEST_EVENT_ID}/p1.webp`,
      SIGNED_URL_EXPIRY_SECONDS
    )

    // -------------------------------------------------------------------------
    // STAGE 4: High-Resolution Photo Download Access Verification
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photo_id: 'p-1',
        event_id: TEST_EVENT_ID,
        storage_path: `originals/${TEST_EVENT_ID}/p1.jpg`,
        allowed: true
      },
      error: null
    } as any)

    vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
      url: 'https://test.storage/originals/p1.jpg',
      error: null
    })

    const downloadRes = await getPhotoDownloadUrl('p-1')
    expect(downloadRes.error).toBeNull()
    expect(downloadRes.data?.original_url).toBe('https://test.storage/originals/p1.jpg')
    expect(supabase.rpc).toHaveBeenCalledWith('get_photo_download_access', {
      p_photo_id: 'p-1'
    })

    // -------------------------------------------------------------------------
    // STAGE 5: False Positive Removal ("Not Me" Flow)
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        match_id: 'm-auto-1',
        status: 'rejected'
      },
      error: null
    } as any)

    const notMeRes = await reportMatchNotMe('m-auto-1')
    expect(notMeRes.error).toBeNull()
    expect(notMeRes.data?.status).toBe('rejected')
    expect(supabase.rpc).toHaveBeenCalledWith('report_match_not_me', {
      p_match_id: 'm-auto-1'
    })

    // -------------------------------------------------------------------------
    // STAGE 6: Guest Missing Photo Inquiry Submission (FEATURE.md §7)
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        inquiry_id: 'inq-stage-99',
        event_id: TEST_EVENT_ID,
        inquiry_type: 'missing_photo'
      },
      error: null
    } as any)

    const inqRes = await submitGuestInquiry(
      TEST_EVENT_ID,
      'missing_photo',
      'I was in the dinner group photo near table 4'
    )
    expect(inqRes.error).toBeNull()
    expect(inqRes.data?.success).toBe(true)
    expect(supabase.rpc).toHaveBeenCalledWith('submit_guest_inquiry', {
      p_event_id: TEST_EVENT_ID,
      p_inquiry_type: 'missing_photo',
      p_message: 'I was in the dinner group photo near table 4'
    })

    // -------------------------------------------------------------------------
    // STAGE 7: Multi-Photo Batch Download Runner
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photo_id: 'p-2',
        event_id: TEST_EVENT_ID,
        storage_path: `originals/${TEST_EVENT_ID}/p2.jpg`,
        allowed: true
      },
      error: null
    } as any)

    vi.mocked(getSignedDownloadUrl).mockResolvedValueOnce({
      url: 'https://test.storage/originals/p2.jpg',
      error: null
    })

    const progressTracker: number[] = []
    const batchRes = await downloadBatchPhotos(['p-2'], (completed) => {
      progressTracker.push(completed)
    })

    expect(batchRes.successful).toBe(1)
    expect(batchRes.failed).toBe(0)
    expect(progressTracker).toContain(1)

    // -------------------------------------------------------------------------
    // STAGE 8: Consent Revocation Barrier Check (C-PRIV-01 & C-PRIV-03)
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photos: [],
        next_cursor: null,
        has_more: false,
        total_count: 0,
        error: 'consent_required'
      },
      error: null
    } as any)

    const revokedRes = await fetchMyPhotos(TEST_EVENT_ID)
    expect(revokedRes.data?.error).toBe('consent_required')
    expect(revokedRes.data?.photos).toEqual([])
    expect(revokedRes.data?.total_count).toBe(0)
  })
})
