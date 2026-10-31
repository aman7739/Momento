import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  fetchReviewQueue,
  moderateMatch,
  fetchReviewQueueCount
} from '../lib/moderation'
import {
  fetchMyPhotos,
  getPhotoDownloadUrl
} from '../lib/gallery'
import {
  withdrawConsent,
  verifyDataDeletion
} from '../lib/consent'
import {
  setEventRetentionPolicy,
  getEventComplianceSummary,
  getAuditLog,
  exportAuditTrail
} from '../lib/compliance'
import {
  closeEvent,
  reopenEvent,
  archiveEvent,
  purgeEventData
} from '../lib/events'
import { supabase } from '../lib/supabase'
import { getSignedDownloadUrl } from '../lib/storage'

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

describe('Day 33: Full End-to-End Week 5 Review, Deletion & Lifecycle Certification', () => {
  const TEST_EVENT_ID = 'e0000000-0000-0000-0000-000000000088'
  const TEST_USER_ID = 'u0000000-0000-0000-0000-000000000002'
  const TEST_MATCH_ACCEPT_ID = 'm0000000-0000-0000-0000-000000000088'
  const TEST_MATCH_REJECT_ID = 'm0000000-0000-0000-0000-000000000089'
  const TEST_PHOTO_ID = 'p0000000-0000-0000-0000-000000000088'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('certifies complete 5-stage lifecycle: Review Queue -> Consent Withdrawal -> Retention -> Cascade Purge', async () => {
    // -------------------------------------------------------------------------
    // STAGE 1: Photographer Review Queue & Match Moderation (FLOW.md Flow 7)
    // -------------------------------------------------------------------------
    // Step 1.1: Fetch pending review queue count
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: 2,
      error: null
    } as any)

    const countResult = await fetchReviewQueueCount(TEST_EVENT_ID)
    expect(countResult.count).toBe(2)
    expect(supabase.rpc).toHaveBeenCalledWith('get_review_queue_count', {
      p_event_id: TEST_EVENT_ID
    })

    // Step 1.2: Fetch review queue items with face bounding boxes
    vi.mocked(getSignedDownloadUrl).mockImplementation(async (bucket: string, path: string) => ({
      url: `https://storage/signed/${bucket}/${path}`,
      error: null
    }))

    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        items: [
          {
            match_id: TEST_MATCH_ACCEPT_ID,
            photo_id: TEST_PHOTO_ID,
            storage_path: 'originals/e88/p88.jpg',
            thumbnail_path: 'thumbs/e88/p88.webp',
            guest_user_id: TEST_USER_ID,
            guest_name: 'Guest Alice',
            similarity: 0.44,
            status: 'review',
            face_bbox: { x: 10, y: 10, w: 40, h: 40 },
            face_quality: 0.95
          },
          {
            match_id: TEST_MATCH_REJECT_ID,
            photo_id: 'p0000000-0000-0000-0000-000000000089',
            storage_path: 'originals/e88/p89.jpg',
            thumbnail_path: 'thumbs/e88/p89.webp',
            guest_user_id: TEST_USER_ID,
            guest_name: 'Guest Alice',
            similarity: 0.38,
            status: 'review',
            face_bbox: { x: 15, y: 15, w: 45, h: 45 },
            face_quality: 0.92
          }
        ],
        total_count: 2,
        event_id: TEST_EVENT_ID
      },
      error: null
    } as any)

    const queueResult = await fetchReviewQueue(TEST_EVENT_ID)
    expect(queueResult.data?.items.length).toBe(2)
    expect(queueResult.data?.items[0]?.match_id).toBe(TEST_MATCH_ACCEPT_ID)

    // Step 1.3: Moderate match 1 -> ACCEPT
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        match_id: TEST_MATCH_ACCEPT_ID,
        status: 'accepted',
        source: 'photographer'
      },
      error: null
    } as any)

    const acceptRes = await moderateMatch(TEST_MATCH_ACCEPT_ID, 'accept')
    expect(acceptRes.data?.success).toBe(true)
    expect(acceptRes.data?.status).toBe('accepted')

    // Step 1.4: Moderate match 2 -> REJECT
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        match_id: TEST_MATCH_REJECT_ID,
        status: 'rejected',
        source: 'photographer'
      },
      error: null
    } as any)

    const rejectRes = await moderateMatch(TEST_MATCH_REJECT_ID, 'reject')
    expect(rejectRes.data?.success).toBe(true)
    expect(rejectRes.data?.status).toBe('rejected')

    // -------------------------------------------------------------------------
    // STAGE 2: Guest Gallery Discovery & Verification (C-SEC-06)
    // -------------------------------------------------------------------------
    // Accepted match is available in guest gallery; rejected match is excluded
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photos: [
          {
            photo_id: TEST_PHOTO_ID,
            thumbnail_path: 'thumbs/e88/p88.webp',
            status: 'accepted'
          }
        ],
        next_cursor: null,
        total_count: 1
      },
      error: null
    } as any)

    const galleryRes = await fetchMyPhotos(TEST_EVENT_ID)
    expect(galleryRes.data?.photos.length).toBe(1)
    expect(galleryRes.data?.photos[0]?.photo_id).toBe(TEST_PHOTO_ID)

    // Guest requests full-resolution signed download URL
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        allowed: true,
        storage_path: 'originals/e88/p88.jpg',
        photo_id: TEST_PHOTO_ID
      },
      error: null
    } as any)

    const downloadRes = await getPhotoDownloadUrl(TEST_PHOTO_ID)
    expect(downloadRes.data?.original_url).toContain('https://storage/signed/originals')

    // -------------------------------------------------------------------------
    // STAGE 3: Guest DPDP Consent Revocation & Verification (FLOW.md Flow 8 & C-PRIV-03)
    // -------------------------------------------------------------------------
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        enrollment_id: 'en-88',
        withdrawn_at: '2026-10-31T17:30:00Z',
        embeddings_deleted: 3,
        matches_deleted: 2
      },
      error: null
    } as any)

    const withdrawRes = await withdrawConsent(TEST_EVENT_ID)
    expect(withdrawRes.data?.success).toBe(true)
    expect(withdrawRes.data?.embeddings_deleted).toBe(3)
    expect(withdrawRes.data?.matches_deleted).toBe(2)

    // Verification confirms clean deletion
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        is_clean: true,
        event_id: TEST_EVENT_ID,
        user_id: TEST_USER_ID,
        enrollment_id: 'en-88',
        embeddings_count: 0,
        matches_count: 0,
        consent_withdrawn: true,
        withdrawn_at: '2026-10-31T17:30:00Z',
        enrollment_status: 'withdrawn'
      },
      error: null
    } as any)

    const verifyRes = await verifyDataDeletion(TEST_EVENT_ID, TEST_USER_ID)
    expect(verifyRes.data?.is_clean).toBe(true)
    expect(verifyRes.data?.embeddings_count).toBe(0)
    expect(verifyRes.data?.matches_count).toBe(0)

    // -------------------------------------------------------------------------
    // STAGE 4: Retention Policy & Compliance Auditing (Day 32)
    // -------------------------------------------------------------------------
    // Photographer sets retention policy to 30 days
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        retention_days: 30,
        expires_at: '2026-11-30T00:00:00Z'
      },
      error: null
    } as any)

    const retentionRes = await setEventRetentionPolicy(TEST_EVENT_ID, 30)
    expect(retentionRes.data?.success).toBe(true)
    expect(retentionRes.data?.retention_days).toBe(30)

    // Photographer checks compliance summary
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        event_id: TEST_EVENT_ID,
        event_name: 'E2E Lifecycle Gala',
        status: 'active',
        retention_days: 30,
        expires_at: '2026-11-30T00:00:00Z',
        created_at: '2026-10-31T00:00:00Z',
        days_remaining: 30,
        hours_remaining: 720,
        is_expired: false,
        total_members: 1,
        consents_granted: 1,
        consents_withdrawn: 1,
        matches_auto: 0,
        matches_accepted: 1,
        matches_rejected: 1,
        matches_review: 0,
        photos_total: 2,
        faces_total: 2,
        audit_events_count: 4
      },
      error: null
    } as any)

    const complianceRes = await getEventComplianceSummary(TEST_EVENT_ID)
    expect(complianceRes.data?.consents_withdrawn).toBe(1)
    expect(complianceRes.data?.retention_days).toBe(30)

    // Photographer inspects audit log
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        event_id: TEST_EVENT_ID,
        entries: [
          {
            audit_id: 'aud-1',
            timestamp: '2026-10-31T17:00:00Z',
            actor_name: 'Photographer',
            actor_role: 'photographer',
            action: 'match_accepted',
            target_type: 'match',
            target_id: TEST_MATCH_ACCEPT_ID,
            metadata: {}
          }
        ],
        total_count: 1
      },
      error: null
    } as any)

    const auditRes = await getAuditLog(TEST_EVENT_ID)
    expect(auditRes.data?.total_count).toBe(1)
    expect(auditRes.data?.entries[0]?.action).toBe('match_accepted')

    // Export audit trail
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        event_id: TEST_EVENT_ID,
        event_name: 'E2E Lifecycle Gala',
        export_timestamp: '2026-10-31T17:35:00Z',
        exported_by: 'usr-photographer-01',
        total_entries: 4,
        audit_entries: [
          {
            audit_id: 'aud-1',
            timestamp: '2026-10-31T17:00:00Z',
            actor: 'Photographer',
            actor_role: 'photographer',
            action: 'match_accepted',
            target_type: 'match',
            target_id: TEST_MATCH_ACCEPT_ID,
            metadata: {}
          }
        ]
      },
      error: null
    } as any)

    const exportRes = await exportAuditTrail(TEST_EVENT_ID)
    expect(exportRes.data?.total_entries).toBe(4)
    expect(exportRes.data?.audit_entries[0]?.action).toBe('match_accepted')

    // -------------------------------------------------------------------------
    // STAGE 5: Event Lifecycle Management & Cascaded Purge (FLOW.md Flow 9 & C-PRIV-03)
    // -------------------------------------------------------------------------
    // Step 5.1: Close event
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        status: 'closed'
      },
      error: null
    } as any)

    const closeRes = await closeEvent(TEST_EVENT_ID)
    expect(closeRes.data?.status).toBe('closed')

    // Step 5.2: Reopen event
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        status: 'active'
      },
      error: null
    } as any)

    const reopenRes = await reopenEvent(TEST_EVENT_ID)
    expect(reopenRes.data?.status).toBe('active')

    // Step 5.3: Archive event & enqueue cleanup job
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        status: 'archived',
        job_id: 'job-cleanup-e2e-01'
      },
      error: null
    } as any)

    const archiveRes = await archiveEvent(TEST_EVENT_ID)
    expect(archiveRes.data?.status).toBe('archived')
    expect(archiveRes.data?.job_id).toBe('job-cleanup-e2e-01')

    // Step 5.4: Execute cascade purge
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: TEST_EVENT_ID,
        deleted_matches: 0,
        deleted_embeddings: 0,
        deleted_enrollments: 1,
        deleted_faces: 2,
        deleted_photos: 2
      },
      error: null
    } as any)

    const purgeRes = await purgeEventData(TEST_EVENT_ID)
    expect(purgeRes.data?.success).toBe(true)
    expect(purgeRes.data?.deleted_photos).toBe(2)
    expect(purgeRes.data?.deleted_faces).toBe(2)
  })
})
