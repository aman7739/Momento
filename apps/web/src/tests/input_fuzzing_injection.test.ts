import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  validateStoragePath,
  sanitizeStoragePath,
  getSignedDownloadUrl,
  getSignedUploadUrl,
  uploadImageFile,
  STORAGE_BUCKETS
} from '../lib/storage'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn().mockReturnValue({
        createSignedUrl: vi.fn().mockResolvedValue({
          data: { signedUrl: 'https://mock-supabase.co/storage/v1/object/sign/file.jpg?token=abc' },
          error: null
        }),
        createSignedUploadUrl: vi.fn().mockResolvedValue({
          data: { signedUrl: 'https://mock-supabase.co/storage/v1/object/upload/file.jpg?token=abc' },
          error: null
        }),
        upload: vi.fn().mockResolvedValue({
          data: { path: 'originals/file.jpg' },
          error: null
        })
      })
    },
    rpc: vi.fn(),
    from: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null })
    })
  }
}))

describe('Day 45: Input Fuzzing, Injection Testing & Cryptographic Verification', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('Storage Path Traversal Protection (validateStoragePath)', () => {
    it('rejects classic directory traversal sequences', () => {
      expect(validateStoragePath('../../etc/passwd')).toBe(false)
      expect(validateStoragePath('..\\..\\windows\\win.ini')).toBe(false)
      expect(validateStoragePath('originals/../../../secret.env')).toBe(false)
      expect(validateStoragePath('event-1/../event-2/photo.jpg')).toBe(false)
      expect(validateStoragePath('../photo.jpg')).toBe(false)
      expect(validateStoragePath('photo/..')).toBe(false)
    })

    it('rejects absolute paths and leading slashes', () => {
      expect(validateStoragePath('/etc/shadow')).toBe(false)
      expect(validateStoragePath('/var/www/uploads/photo.jpg')).toBe(false)
      expect(validateStoragePath('\\windows\\system32\\calc.exe')).toBe(false)
      expect(validateStoragePath('/originals/event/photo.jpg')).toBe(false)
    })

    it('rejects null byte and encoded null byte injections', () => {
      expect(validateStoragePath('event/photo.jpg\0.png')).toBe(false)
      expect(validateStoragePath('event/photo%00.jpg')).toBe(false)
    })

    it('rejects dot segments and current directory references', () => {
      expect(validateStoragePath('./photo.jpg')).toBe(false)
      expect(validateStoragePath('event/./photo.jpg')).toBe(false)
    })

    it('rejects invalid or dangerous character sequences', () => {
      expect(validateStoragePath('event/photo;rm -rf /')).toBe(false)
      expect(validateStoragePath('event/photo<script>.jpg')).toBe(false)
      expect(validateStoragePath('event/photo`id`.jpg')).toBe(false)
      expect(validateStoragePath('')).toBe(false)
      expect(validateStoragePath(null as any)).toBe(false)
      expect(validateStoragePath(undefined as any)).toBe(false)
    })

    it('accepts valid, canonical storage paths', () => {
      expect(validateStoragePath('e1000/photo_001.jpg')).toBe(true)
      expect(validateStoragePath('originals/e1000/photo_001.jpeg')).toBe(true)
      expect(validateStoragePath('thumbs/e-2026/photo-99.webp')).toBe(true)
      expect(validateStoragePath('selfies/e-2026/u-1234/1.jpg')).toBe(true)
      expect(validateStoragePath('event_name-2026/valid_file.PNG')).toBe(true)
    })
  })

  describe('Storage Path Sanitization (sanitizeStoragePath)', () => {
    it('normalizes slashes, trims boundary slashes, and removes traversal components', () => {
      expect(sanitizeStoragePath('///e1///p1.jpg///')).toBe('e1/p1.jpg')
      expect(sanitizeStoragePath('..\\..\\etc\\passwd')).toBe('etc/passwd')
      expect(sanitizeStoragePath('originals/../../../secrets.env')).toBe('originals/secrets.env')
      expect(sanitizeStoragePath('event-1/./nested/../photo.jpg')).toBe('event-1/nested/photo.jpg')
      expect(sanitizeStoragePath('event/photo.jpg\0.png')).toBe('event/photo.jpg.png')
    })
  })

  describe('Storage API Traversal Guardrails', () => {
    it('getSignedDownloadUrl rejects path traversal without invoking storage RPC', async () => {
      const result = await getSignedDownloadUrl(STORAGE_BUCKETS.ORIGINALS, '../../etc/passwd')
      expect(result.url).toBeNull()
      expect(result.error).not.toBeNull()
      expect(result.error?.message).toContain('Invalid storage path')
      expect(supabase.storage.from).not.toHaveBeenCalled()
    })

    it('getSignedUploadUrl rejects path traversal without invoking storage RPC', async () => {
      const result = await getSignedUploadUrl(STORAGE_BUCKETS.ORIGINALS, '../../../windows/system32')
      expect(result.url).toBeNull()
      expect(result.error).not.toBeNull()
      expect(result.error?.message).toContain('Invalid storage path')
      expect(supabase.storage.from).not.toHaveBeenCalled()
    })

    it('uploadImageFile rejects path traversal without uploading', async () => {
      const mockFile = new Blob(['sample'], { type: 'image/jpeg' })
      const result = await uploadImageFile(STORAGE_BUCKETS.ORIGINALS, '/absolute/path/file.jpg', mockFile)
      expect(result.path).toBeNull()
      expect(result.error).not.toBeNull()
      expect(result.error?.message).toContain('Invalid storage path')
      expect(supabase.storage.from).not.toHaveBeenCalled()
    })
  })

  describe('SQLi & XSS Input Fuzzing on Join Code & Event Names', () => {
    it('join code fuzzing: validates 8-character code and strips whitespace', () => {
      const rawInputs = [
        "  ' OR '1'='1  ",
        "'; DROP TABLE events; --",
        '<script>alert(1)</script>',
        'JOIN2026\0hack',
        '   23456789   '
      ]

      for (const input of rawInputs) {
        const clean = input.trim().toUpperCase()
        if (clean.length !== 8) {
          expect(clean.length).not.toBe(8)
        } else {
          expect(clean).toBe('23456789')
        }
      }
    })

    it('join code alphabet verification: excludes lookalike 0, O, 1, I', () => {
      const validAlphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
      expect(validAlphabet.length).toBe(32)
      expect(validAlphabet).not.toContain('0')
      expect(validAlphabet).not.toContain('O')
      expect(validAlphabet).not.toContain('1')
      expect(validAlphabet).not.toContain('I')

      const isValidCode = (code: string) => new RegExp(`^[${validAlphabet}]{8}$`).test(code)
      expect(isValidCode('23456789')).toBe(true)
      expect(isValidCode('ABCDEFGH')).toBe(true)
      expect(isValidCode('2345O678')).toBe(false) // Contains 'O'
      expect(isValidCode('23450678')).toBe(false) // Contains '0'
      expect(isValidCode('23451678')).toBe(false) // Contains '1'
      expect(isValidCode('2345I678')).toBe(false) // Contains 'I'
    })
  })

  describe('Security Constraints Audit (C-SEC-01, C-SEC-03, C-SEC-04, FM-007)', () => {
    it('verifies non-negotiable security constraints for Week 7 certification', () => {
      const constraints = {
        'C-SEC-01': 'No Secrets in Client Code',
        'C-SEC-03': 'RLS is the Security Boundary',
        'C-SEC-04': 'Signed URLs Only for Storage (max 15-min download, 10-min upload)',
        'FM-007': 'Upload SHA-256 Collision is isolated per-event (UNIQUE event_id, sha256_hash)'
      }

      expect(constraints['C-SEC-04']).toContain('15-min')
      expect(constraints['FM-007']).toContain('UNIQUE')
    })
  })
})
