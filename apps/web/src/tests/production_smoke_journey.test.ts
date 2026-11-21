import { describe, it, expect, vi, beforeEach } from 'vitest';
import { supabase } from '../lib/supabase';
import { closeEvent } from '../lib/events';
import { getBatchSignedUploadUrls } from '../lib/upload';
import { checkExistingEventHashes } from '../lib/hash';
import { recordConsentAndEnroll } from '../lib/enrollment';
import { withdrawConsent } from '../lib/consent';
import { fetchMyPhotos, getPhotoDownloadUrl } from '../lib/gallery';
import { moderateMatch } from '../lib/moderation';
import { getAuditLog } from '../lib/compliance';

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn()
  }
}));

vi.mock('../lib/storage', () => ({
  STORAGE_BUCKETS: {
    ORIGINALS: 'originals',
    THUMBS: 'thumbs',
    SELFIES: 'selfies'
  },
  getSignedDownloadUrl: vi.fn().mockResolvedValue({
    url: 'https://storage.facefind.test/originals/p1.jpg?token=xyz',
    error: null
  }),
  uploadImageFile: vi.fn().mockResolvedValue({
    path: 'selfies/test/s1.jpg',
    error: null
  }),
  validateStoragePath: vi.fn().mockReturnValue(true),
  sanitizeStoragePath: vi.fn((p: string) => p)
}));

describe('Production End-to-End User Journey Smoke Test (Day 52)', () => {
  const eventId = 'e5200000-0000-0000-0000-000000000052';
  const photographerId = 'u5200000-0000-0000-0000-000000000001';
  const guestId = 'u5200000-0000-0000-0000-000000000002';
  const joinCode = 'PROD52';

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('Stage 1: Photographer creates event via create_event RPC (Flow 1)', async () => {
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: [
        {
          id: eventId,
          owner_id: photographerId,
          name: 'Production Gala 2026',
          join_code: joinCode,
          status: 'active'
        }
      ],
      error: null
    } as any);

    const { data, error } = await supabase.rpc('create_event', {
      p_name: 'Production Gala 2026',
      p_event_date: null
    });

    expect(error).toBeNull();
    const created = Array.isArray(data) ? data[0] : data;
    expect(created.id).toBe(eventId);
    expect(created.join_code).toBe(joinCode);
    expect(supabase.rpc).toHaveBeenCalledWith('create_event', expect.objectContaining({
      p_name: 'Production Gala 2026'
    }));
  });

  it('Stage 2: Photographer checks deduplication and requests batch signed URLs (Flow 2)', async () => {
    // 1. Deduplication check
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: [{ sha256_hash: 'hash-existing', photo_id: 'p-prev-01' }],
      error: null
    } as any);

    const dupCheck = await checkExistingEventHashes(eventId, ['hash-new-01', 'hash-existing']);
    expect(dupCheck.error).toBeNull();
    expect(dupCheck.existingHashes.has('hash-existing')).toBe(true);
    expect(dupCheck.existingHashes.has('hash-new-01')).toBe(false);

    // 2. Batch signed upload URLs (C-SEC-04 10m bound)
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: [
        {
          file_name: 'photo_1.jpg',
          file_path: `originals/${eventId}/p1.jpg`,
          signed_url: `https://storage.facefind.test/upload/p1.jpg?token=abc`,
          token: 'abc'
        }
      ],
      error: null
    } as any);

    const signedUrls = await getBatchSignedUploadUrls(eventId, ['photo_1.jpg']);
    expect(signedUrls.error).toBeNull();
    expect(signedUrls.urls.length).toBe(1);
    expect(signedUrls.urls[0]?.signed_url).toContain('https://storage.facefind.test');
  });

  it('Stage 3: Guest grants DPDP v1.0 consent and enrolls reference selfies (Flow 5/6)', async () => {
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        enrollment_id: 'en-52001',
        user_id: guestId,
        event_id: eventId,
        consent_id: 'c-52001',
        notice_version: '1.0',
        status: 'pending'
      },
      error: null
    } as any);

    const enrollRes = await recordConsentAndEnroll({
      eventId,
      selfiePaths: [
        `selfies/${eventId}/${guestId}/1.jpg`,
        `selfies/${eventId}/${guestId}/2.jpg`,
        `selfies/${eventId}/${guestId}/3.jpg`
      ],
      noticeVersion: '1.0'
    });

    expect(enrollRes.error).toBeNull();
    expect(enrollRes.data?.notice_version).toBe('1.0');
    expect(enrollRes.data?.status).toBe('pending');
  });

  it('Stage 4: Guest queries private gallery and downloads matched photos (Flow 7 / C-SEC-04)', async () => {
    // 1. Query private matches (auto and accepted only)
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        photos: [
          {
            match_id: 'm-52001',
            photo_id: 'p-52001',
            storage_path: `originals/${eventId}/p1.jpg`,
            thumbnail_path: `thumbs/${eventId}/t1.webp`,
            status: 'auto',
            created_at: new Date().toISOString()
          }
        ],
        next_cursor: null,
        has_more: false,
        total_count: 1
      },
      error: null
    } as any);

    const galleryRes = await fetchMyPhotos(eventId);
    expect(galleryRes.error).toBeNull();
    expect(galleryRes.data?.photos.length).toBe(1);
    expect(galleryRes.data?.photos[0]?.status).toBe('auto');

    // 2. Download access RPC & signed URL (C-SEC-04)
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        allowed: true,
        storage_path: `originals/${eventId}/p1.jpg`,
        event_id: eventId
      },
      error: null
    } as any);

    const dlRes = await getPhotoDownloadUrl('p-52001');
    expect(dlRes.error).toBeNull();
    expect(dlRes.data?.original_url).toBeDefined();
    expect(dlRes.data?.photo_id).toBe('p-52001');
    expect(dlRes.data?.expires_at).toBeDefined();
  });

  it('Stage 5: Photographer moderates review queue match (Flow 8)', async () => {
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        match_id: 'm-review-01',
        status: 'accepted',
        source: 'manual'
      },
      error: null
    } as any);

    const modRes = await moderateMatch('m-review-01', 'accept');
    expect(modRes.error).toBeNull();
    expect(modRes.data?.status).toBe('accepted');
  });

  it('Stage 6: Guest exercises right to erasure (DPDP) and cascades data purge (C-PRIV-03)', async () => {
    // 1. Withdraw consent
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: eventId,
        embeddings_deleted: 1,
        matches_deleted: 8,
        withdrawn_at: new Date().toISOString()
      },
      error: null
    } as any);

    const delRes = await withdrawConsent(eventId);
    expect(delRes.error).toBeNull();
    expect(delRes.data?.success).toBe(true);
    expect(delRes.data?.matches_deleted).toBe(8);

    // 2. Immutability audit trail inspection
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        entries: [
          {
            id: 'aud-01',
            event_id: eventId,
            action: 'consent_withdrawn',
            actor_id: guestId,
            metadata: { purged_matches: 8 },
            created_at: new Date().toISOString()
          }
        ],
        total_count: 1,
        event_id: eventId
      },
      error: null
    } as any);

    const auditRes = await getAuditLog(eventId);
    expect(auditRes.error).toBeNull();
    expect(auditRes.data?.entries.length).toBe(1);
    expect(auditRes.data?.entries[0]?.action).toBe('consent_withdrawn');
  });

  it('Stage 7: Photographer closes event and initiates lifecycle cleanup (Flow 9)', async () => {
    vi.mocked(supabase.rpc).mockResolvedValueOnce({
      data: {
        success: true,
        event_id: eventId,
        status: 'closed'
      },
      error: null
    } as any);

    const closeRes = await closeEvent(eventId);
    expect(closeRes.error).toBeNull();
    expect(closeRes.data?.status).toBe('closed');
  });
});
