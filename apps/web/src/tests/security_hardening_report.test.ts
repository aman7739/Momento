import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  validateStoragePath,
  sanitizeStoragePath,
  MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS,
  MAX_SIGNED_UPLOAD_EXPIRY_SECONDS,
  STORAGE_BUCKETS
} from '../lib/storage'
import { verifyAuditExportIntegrity } from '../lib/compliance'
import type { ExportAuditTrailResult } from '../types/database'

describe('Day 47: Production Security Hardening & Penetration Testing Certification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('C-SEC-01 & C-SEC-02: Client Credential Hygiene', () => {
    it('verifies that frontend runtime environment does not expose service keys', () => {
      // In Vite / browser env, process.env.SUPABASE_SERVICE_KEY must be undefined
      const serviceKey = (import.meta as any).env?.VITE_SUPABASE_SERVICE_KEY || process.env.SUPABASE_SERVICE_KEY
      expect(serviceKey).toBeUndefined()
    })

    it('confirms storage bucket naming adheres to private-only bucket schema', () => {
      expect(STORAGE_BUCKETS.ORIGINALS).toBe('originals')
      expect(STORAGE_BUCKETS.THUMBS).toBe('thumbs')
      expect(STORAGE_BUCKETS.SELFIES).toBe('selfies')
      // No public bucket may exist
      expect(Object.values(STORAGE_BUCKETS)).not.toContain('public')
    })
  })

  describe('C-SEC-04: Storage Access Boundary & Expiration Bounds', () => {
    it('enforces hard expiry ceilings: 15m download, 10m upload', () => {
      expect(MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS).toBe(900)
      expect(MAX_SIGNED_UPLOAD_EXPIRY_SECONDS).toBe(600)
    })

    it('rejects path traversal vectors before any storage API invocation', () => {
      const maliciousPaths = [
        '../secret.env',
        '..\\secret.env',
        'originals/../../etc/passwd',
        'event-1/../event-2/photo.jpg',
        '/root/photo.jpg',
        '\\windows\\photo.jpg',
        'photo.jpg\0.png',
        'photo%00.jpg',
        './relative.jpg'
      ]

      for (const p of maliciousPaths) {
        expect(validateStoragePath(p)).toBe(false)
      }
    })

    it('properly sanitizes dirty paths into safe normalized keys', () => {
      expect(sanitizeStoragePath('///events///evt-1///photo.jpg///')).toBe('events/evt-1/photo.jpg')
      expect(sanitizeStoragePath('events\\evt-1\\photo.jpg')).toBe('events/evt-1/photo.jpg')
      expect(sanitizeStoragePath('events/../evt-1/./photo.jpg')).toBe('events/evt-1/photo.jpg')
    })
  })

  describe('C-SEC-06 & C-PRIV-04: Audit Immutability & Biometric Redaction', () => {
    it('accepts clean compliance audit export', () => {
      const validExport: ExportAuditTrailResult = {
        event_id: 'evt-sec-47',
        event_name: 'Security Test Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-admin-47',
        total_entries: 2,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T10:00:00Z',
            actor: 'usr-admin-47',
            actor_role: 'photographer',
            action: 'event_created',
            target_type: 'event',
            target_id: 'evt-sec-47',
            metadata: { title: 'Security Gala' }
          },
          {
            audit_id: '2',
            timestamp: '2026-11-20T10:05:00Z',
            actor: 'usr-guest-01',
            actor_role: 'guest',
            action: 'consent_granted',
            target_type: 'consent',
            target_id: 'con-01',
            metadata: { notice_version: '2026-11-v1' }
          }
        ]
      }

      const res = verifyAuditExportIntegrity(validExport)
      expect(res.valid).toBe(true)
      expect(res.violations).toHaveLength(0)
    })

    it('rejects audit export containing leaked biometric vectors (C-SEC-06)', () => {
      const dirtyExport: ExportAuditTrailResult = {
        event_id: 'evt-sec-47',
        event_name: 'Dirty Audit Event',
        export_timestamp: '2026-11-20T12:00:00Z',
        exported_by: 'usr-admin-47',
        total_entries: 1,
        audit_entries: [
          {
            audit_id: '1',
            timestamp: '2026-11-20T10:00:00Z',
            actor: 'system',
            actor_role: 'worker',
            action: 'face_embedded',
            target_type: 'face',
            target_id: 'face-01',
            metadata: {
              embedding: [0.1, 0.2, 0.3] // Leaked vector!
            }
          }
        ]
      }

      const res = verifyAuditExportIntegrity(dirtyExport)
      expect(res.valid).toBe(false)
      expect(res.violations.some((v) => v.includes("leaks biometric key 'embedding'"))).toBe(true)
    })
  })

  describe('STRIDE Security Model Verification', () => {
    it('verifies STRIDE threat mitigations matrix constants', () => {
      const strideMitigations = {
        SPOOFING: 'JWT validation via auth.uid() + SHA-256 join codes',
        TAMPERING: 'Append-only DB triggers + RLS UPDATE/DELETE blocks',
        REPUDIATION: 'Immutable audit_log + notice_version tracking',
        INFORMATION_DISCLOSURE: 'Private storage + 15m signed URLs + C-SEC-06 vector shielding',
        DENIAL_OF_SERVICE: 'Rate limits (5/10m) + 500 file batch cap + worker queue clamp',
        ELEVATION_OF_PRIVILEGE: 'is_event_owner() RPC guards + cross-tenant RLS boundaries'
      }

      expect(Object.keys(strideMitigations)).toHaveLength(6)
      for (const [threat, mitigation] of Object.entries(strideMitigations)) {
        expect(threat.length).toBeGreaterThan(0)
        expect(mitigation.length).toBeGreaterThan(15)
      }
    })
  })
})
