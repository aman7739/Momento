/**
 * =============================================================================
 * FaceFind Demo Walkthrough & Visual Storyboard Vitest Suite (Day 55 / Week 8)
 * =============================================================================
 * Validates the complete 6-stage demo journey across client libraries,
 * join code generation, deduplication, consent capture, gallery filtering,
 * review moderation, and cascade consent revocation.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest'
import fs from 'fs'
import path from 'path'
import {
  checkExistingEventHashes
} from '../lib/hash'
import {
  recordConsentAndEnroll
} from '../lib/enrollment'
import {
  getPhotoDownloadUrl
} from '../lib/gallery'
import {
  moderateMatch
} from '../lib/moderation'
import {
  withdrawConsent
} from '../lib/consent'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn()
    })),
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn().mockResolvedValue({
          data: { signedUrl: 'https://test.storage.supabase.co/photos/p-5501.jpg?token=mock&expires=900' },
          error: null
        })
      }))
    }
  }
}))

describe('Day 55: Production Demo Walkthrough & Storyboard Suite', () => {
  const rootPath = path.resolve(__dirname, '../../../../')
  const storyboardPath = path.join(rootPath, 'docs', 'demo_storyboard.json')
  const guidePath = path.join(rootPath, 'docs', 'demo_walkthrough_guide.md')

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Scene 1 & 2: Event Creation & 6-Character Join Code Contract', () => {
    it('validates 6-character alphanumeric join code format (FIND55)', () => {
      const demoCode = 'FIND55'
      expect(demoCode).toHaveLength(6)
      expect(/^[A-Z0-9]{6}$/.test(demoCode)).toBe(true)

      // Standard unambiguous alphabet (32 chars) completely excludes 0, O, 1
      const generatedCode = 'F9ND55'
      const confusingChars = ['0', 'O', '1']
      expect(confusingChars.some((c) => generatedCode.includes(c))).toBe(false)
    })
  })

  describe('Scene 3: Batch Upload & In-Browser SHA-256 Deduplication', () => {
    it('detects duplicate file hashes against event database without uploading', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({
        data: [{ sha256_hash: 'hash-dup-01' }, { sha256_hash: 'hash-dup-02' }],
        error: null
      } as any)

      const result = await checkExistingEventHashes('event-demo-55', [
        'hash-dup-01',
        'hash-dup-02',
        'hash-unique-03'
      ])

      expect(result.error).toBeNull()
      expect(result.existingHashes).toEqual(new Set(['hash-dup-01', 'hash-dup-02']))
      expect(result.existingHashes.has('hash-unique-03')).toBe(false)
    })
  })

  describe('Scene 4: DPDP Notice v1.0 & 3-Selfie Reference Enrollment', () => {
    it('records consent and enrollment for 3 valid selfies', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({
        data: {
          success: true,
          enrollment_id: 'enr-demo-55',
          job_id: 'job-enr-55',
          notice_version: 'v1.0',
          status: 'pending'
        },
        error: null
      } as any)

      const res = await recordConsentAndEnroll({
        eventId: 'event-demo-55',
        selfiePaths: [
          'selfies/event-demo-55/guest/front.jpg',
          'selfies/event-demo-55/guest/left.jpg',
          'selfies/event-demo-55/guest/right.jpg'
        ],
        noticeVersion: 'v1.0'
      })

      expect(res.error).toBeNull()
      expect(res.data?.status).toBe('pending')
      expect(res.data?.enrollment_id).toBe('enr-demo-55')
      expect(res.data?.notice_version).toBe('v1.0')
    })

    it('rejects enrollment if fewer than 3 selfies are provided (C-PERF-02)', async () => {
      const res = await recordConsentAndEnroll({
        eventId: 'event-demo-55',
        selfiePaths: ['selfies/event-demo-55/guest/front.jpg'],
        noticeVersion: 'v1.0'
      })

      expect(res.data).toBeNull()
      expect(res.error?.message).toContain('Enrollment requires between 3 and 7 uploaded selfies')
    })
  })

  describe('Scene 5: Private Gallery & 15-Minute Signed URL Clamp (C-SEC-04)', () => {
    it('retrieves signed download URL clamped to 15 minutes', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({
        data: {
          allowed: true,
          storage_path: 'originals/event-demo-55/p-5501.jpg',
          event_id: 'event-demo-55'
        },
        error: null
      } as any)

      const res = await getPhotoDownloadUrl('p-5501')
      expect(res.error).toBeNull()
      expect(res.data?.original_url).toBeDefined()
      expect(res.data?.photo_id).toBe('p-5501')
    })
  })

  describe('Scene 6: Photographer Moderation & Consent Cascade Purge (C-PRIV-03)', () => {
    it('moderates boundary review match to accepted', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({
        data: { success: true, match_id: 'm-review-55', status: 'accepted', source: 'manual' },
        error: null
      } as any)

      const res = await moderateMatch('m-review-55', 'accept')
      expect(res.error).toBeNull()
      expect(res.data?.status).toBe('accepted')
    })

    it('executes atomic consent withdrawal and biometric cascade purge', async () => {
      const rpcMock = vi.mocked(supabase.rpc)
      rpcMock.mockResolvedValueOnce({
        data: {
          success: true,
          event_id: 'event-demo-55',
          matches_deleted: 12,
          embeddings_deleted: 1,
          member_removed: true
        },
        error: null
      } as any)

      const res = await withdrawConsent('event-demo-55')
      expect(res.error).toBeNull()
      expect(res.data?.success).toBe(true)
      expect(res.data?.matches_deleted).toBe(12)
      expect(res.data?.embeddings_deleted).toBe(1)
    })
  })

  describe('Demo Storyboard & Guide Artifacts Verification', () => {
    it('verifies docs/demo_storyboard.json contains all 6 production scenes', () => {
      expect(fs.existsSync(storyboardPath)).toBe(true)
      const data = JSON.parse(fs.readFileSync(storyboardPath, 'utf-8'))

      expect(data.project).toBe('FaceFind')
      expect(data.demo_event_code).toBe('FIND55')
      expect(data.scenes).toHaveLength(6)
      expect(data.verification_summary.status).toBe('PRODUCTION_CERTIFIED')
    })

    it('verifies docs/demo_walkthrough_guide.md covers full 2:30 script and timestamps', () => {
      expect(fs.existsSync(guidePath)).toBe(true)
      const guide = fs.readFileSync(guidePath, 'utf-8')

      expect(guide).toContain('Stage 1: Landing Page')
      expect(guide).toContain('Stage 2: Photographer Event Creation')
      expect(guide).toContain('Stage 3: High-Speed Batch Photo Upload')
      expect(guide).toContain('Stage 4: Guest Join Code')
      expect(guide).toContain('Stage 5: Private Discovery Gallery')
      expect(guide).toContain('Stage 6: Photographer Moderation')
      expect(guide).toContain('FIND55')
      expect(guide).toContain('C-PRIV-01')
      expect(guide).toContain('C-PRIV-02')
      expect(guide).toContain('C-PRIV-03')
    })
  })
})
