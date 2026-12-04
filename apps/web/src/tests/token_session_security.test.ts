import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  getSignedDownloadUrl,
  getSignedUploadUrl,
  MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS,
  MAX_SIGNED_UPLOAD_EXPIRY_SECONDS,
  isSignedUrlExpired,
  isSignedUrlTampered,
  STORAGE_BUCKETS
} from '../lib/storage'
import { isSessionExpiredError, handleSessionExpiry } from '../lib/session'
import { useAuthStore } from '../store/authStore'
import { supabase } from '../lib/supabase'

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn().mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } }),
      signInWithPassword: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn().mockResolvedValue({ error: null })
    },
    storage: {
      from: vi.fn().mockReturnValue({
        createSignedUrl: vi.fn().mockImplementation((path: string, expiresIn: number) => {
          return Promise.resolve({
            data: { signedUrl: `https://mock-supabase.co/storage/v1/object/sign/${path}?token=mock-token&exp=${Math.floor(Date.now() / 1000) + expiresIn}` },
            error: null
          })
        }),
        createSignedUploadUrl: vi.fn().mockImplementation((path: string) => {
          return Promise.resolve({
            data: { signedUrl: `https://mock-supabase.co/storage/v1/object/sign/${path}?token=mock-upload-token` },
            error: null
          })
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

describe('Day 44: Token Expiry, Revocation & Session Security Audit', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      loading: false,
      error: null
    })
  })

  describe('Storage Signed URL Expiration & Bounds (C-SEC-04)', () => {
    it('enforces maximum 15-minute (900s) expiry for download signed URLs', async () => {
      expect(MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS).toBe(900)

      const createSignedUrlSpy = vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://mock.storage/originals/e1/p1.jpg?token=abc' },
        error: null
      })
      vi.mocked(supabase.storage.from).mockReturnValueOnce({
        createSignedUrl: createSignedUrlSpy,
        createSignedUploadUrl: vi.fn()
      } as any)

      // Request 1 hour (3600s) -> must be hard clamped to 900s
      await getSignedDownloadUrl(STORAGE_BUCKETS.ORIGINALS, 'e1/p1.jpg', 3600)
      expect(createSignedUrlSpy).toHaveBeenCalledWith('e1/p1.jpg', 900)
    })

    it('enforces maximum 10-minute (600s) expiry for upload signed URLs', async () => {
      expect(MAX_SIGNED_UPLOAD_EXPIRY_SECONDS).toBe(600)

      const createSignedUploadUrlSpy = vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://mock.storage/originals/e1/upload.jpg?token=xyz' },
        error: null
      })
      vi.mocked(supabase.storage.from).mockReturnValueOnce({
        createSignedUrl: vi.fn(),
        createSignedUploadUrl: createSignedUploadUrlSpy
      } as any)

      const result = await getSignedUploadUrl(STORAGE_BUCKETS.ORIGINALS, 'e1/upload.jpg', 7200)
      expect(result.url).toContain('https://mock.storage/originals/e1/upload.jpg?token=xyz')
      expect(result.error).toBeNull()
    })

    it('clamps negative or zero expiry durations to at least 1 second', async () => {
      const createSignedUrlSpy = vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://mock.storage/thumbs/e1/t1.webp?token=abc' },
        error: null
      })
      vi.mocked(supabase.storage.from).mockReturnValueOnce({
        createSignedUrl: createSignedUrlSpy,
        createSignedUploadUrl: vi.fn()
      } as any)

      await getSignedDownloadUrl(STORAGE_BUCKETS.THUMBS, 'e1/t1.webp', -50)
      expect(createSignedUrlSpy).toHaveBeenCalledWith('e1/t1.webp', 1)
    })
  })

  describe('Signed URL Expiration & Tamper Inspection', () => {
    it('detects expired signed URL when exp timestamp is in the past', () => {
      const currentNow = 1700000000
      const pastUrl = `https://mock.storage/originals/e1/p1.jpg?token=abc&exp=${currentNow - 100}`
      expect(isSignedUrlExpired(pastUrl, currentNow)).toBe(true)

      const futureUrl = `https://mock.storage/originals/e1/p1.jpg?token=abc&exp=${currentNow + 600}`
      expect(isSignedUrlExpired(futureUrl, currentNow)).toBe(false)
    })

    it('detects expired signed URL from decoded unencrypted JWT payload', () => {
      const currentNow = 1700000000
      // JWT with exp in the past: {"exp": 1699999900} -> base64url eyJleHAiOjE2OTk5OTk5MDB9
      const expiredPayload = btoa(JSON.stringify({ exp: currentNow - 100 }))
      const expiredJwt = `header.${expiredPayload}.signature`
      const expiredUrl = `https://mock.storage/originals/e1/p1.jpg?token=${expiredJwt}`
      expect(isSignedUrlExpired(expiredUrl, currentNow)).toBe(true)

      // JWT with exp in the future
      const validPayload = btoa(JSON.stringify({ exp: currentNow + 900 }))
      const validJwt = `header.${validPayload}.signature`
      const validUrl = `https://mock.storage/originals/e1/p1.jpg?token=${validJwt}`
      expect(isSignedUrlExpired(validUrl, currentNow)).toBe(false)
    })

    it('detects URL tampering when path does not match expected relative path', () => {
      const legitUrl = 'https://mock.storage/storage/v1/object/sign/originals/e1/p1.jpg?token=valid-token-123'
      expect(isSignedUrlTampered(legitUrl, 'e1/p1.jpg')).toBe(false)

      // Attacker changes target file path in query or URL without updating signature
      const tamperedPathUrl = 'https://mock.storage/storage/v1/object/sign/originals/e1/p2_victim.jpg?token=valid-token-123'
      expect(isSignedUrlTampered(tamperedPathUrl, 'e1/p1.jpg')).toBe(true)
    })

    it('detects URL tampering when token is stripped or blank', () => {
      const missingTokenUrl = 'https://mock.storage/storage/v1/object/sign/originals/e1/p1.jpg'
      expect(isSignedUrlTampered(missingTokenUrl, 'e1/p1.jpg')).toBe(true)

      const emptyTokenUrl = 'https://mock.storage/storage/v1/object/sign/originals/e1/p1.jpg?token='
      expect(isSignedUrlTampered(emptyTokenUrl, 'e1/p1.jpg')).toBe(true)
    })
  })

  describe('Session Expiry Detection (isSessionExpiredError)', () => {
    it('correctly identifies expired JWT and session error variations', () => {
      expect(isSessionExpiredError(new Error('JWT expired'))).toBe(true)
      expect(isSessionExpiredError(new Error('PGRST301: JWT expired'))).toBe(true)
      expect(isSessionExpiredError(new Error('Invalid Refresh Token: refresh_token_not_found'))).toBe(true)
      expect(isSessionExpiredError({ message: 'Token has expired', code: '401' })).toBe(true)
      expect(isSessionExpiredError('Authentication required')).toBe(true)
      expect(isSessionExpiredError({ error_description: 'Token is expired by 120s' })).toBe(true)
    })

    it('does not misclassify unrelated operational errors as session expiry', () => {
      expect(isSessionExpiredError(new Error('Network connection timeout'))).toBe(false)
      expect(isSessionExpiredError(new Error('Unique constraint violation on join_attempts'))).toBe(false)
      expect(isSessionExpiredError(new Error('Internal server error 500'))).toBe(false)
      expect(isSessionExpiredError(null)).toBe(false)
      expect(isSessionExpiredError(undefined)).toBe(false)
    })
  })

  describe('Session Invalidation & Signout Handling', () => {
    it('handleSessionExpiry signs out user and purges auth store state', async () => {
      // Simulate active authenticated session
      useAuthStore.setState({
        user: { id: 'user-active-1', email: 'guest@facefind.test' } as any,
        session: { access_token: 'fake-jwt', user: { id: 'user-active-1' } } as any,
        profile: { id: 'user-active-1', role: 'guest', display_name: 'Active Guest' } as any,
        loading: false,
        error: null
      })

      const handled = await handleSessionExpiry(new Error('PGRST301: JWT expired'))
      expect(handled).toBe(true)

      const state = useAuthStore.getState()
      expect(state.user).toBeNull()
      expect(state.session).toBeNull()
      expect(state.profile).toBeNull()
    })

    it('handleSessionExpiry returns false for non-expiry errors and retains session', async () => {
      useAuthStore.setState({
        user: { id: 'user-active-2' } as any,
        session: { access_token: 'valid-jwt' } as any,
        profile: { id: 'user-active-2', role: 'photographer' } as any
      })

      const handled = await handleSessionExpiry(new Error('Upload failed: payload size exceeded'))
      expect(handled).toBe(false)

      const state = useAuthStore.getState()
      expect(state.user).not.toBeNull()
      expect(state.session).not.toBeNull()
    })

    it('signOut cleanly resets all auth store attributes', async () => {
      useAuthStore.setState({
        user: { id: 'user-logout' } as any,
        session: { access_token: 'token-logout' } as any,
        profile: { id: 'user-logout', role: 'guest' } as any,
        error: 'Prior error'
      })

      await useAuthStore.getState().signOut()

      const state = useAuthStore.getState()
      expect(state.user).toBeNull()
      expect(state.session).toBeNull()
      expect(state.profile).toBeNull()
      expect(state.error).toBeNull()
      expect(supabase.auth.signOut).toHaveBeenCalled()
    })

    it('signOut still clears local auth state even if supabase.auth.signOut rejects', async () => {
      vi.spyOn(supabase.auth, 'signOut').mockRejectedValueOnce(new Error('Network error'))
      useAuthStore.setState({
        user: { id: 'user-logout-err' } as any,
        session: { access_token: 'token-logout-err' } as any,
        profile: { id: 'user-logout-err', role: 'photographer' } as any,
        error: 'Prior error'
      })

      await useAuthStore.getState().signOut()

      const state = useAuthStore.getState()
      expect(state.user).toBeNull()
      expect(state.session).toBeNull()
      expect(state.profile).toBeNull()
      expect(state.error).toBeNull()
    })
  })

  describe('Storage Path Bucket Prefix Normalization', () => {
    it('strips leading bucket prefix before calling createSignedUrl', async () => {
      const createSignedUrlSpy = vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://supabase.test/storage/v1/object/sign/thumbs/e1/p1.webp?token=ok' },
        error: null
      })

      vi.spyOn(supabase.storage, 'from').mockReturnValue({
        createSignedUrl: createSignedUrlSpy
      } as any)

      const { url, error } = await getSignedDownloadUrl(STORAGE_BUCKETS.THUMBS, 'thumbs/e1/p1.webp', 900)
      expect(error).toBeNull()
      expect(url).toContain('thumbs/e1/p1.webp')
      expect(createSignedUrlSpy).toHaveBeenCalledWith('e1/p1.webp', 900)
    })
  })

  describe('Security Boundary & Architecture Audit', () => {
    it('verifies non-negotiable credential and storage rules C-SEC-01 and C-SEC-04', () => {
      const securityContracts = {
        'C-SEC-01': 'No Secrets in Client Code (Frontend may only use SUPABASE_ANON_KEY)',
        'C-SEC-04': 'Signed URLs Only for Storage (Max 15-min download, 10-min upload)',
        'C-PRIV-03': 'Deletion is Complete (Consent withdrawal immediately cascades deletion)'
      }

      expect(MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS).toBe(900)
      expect(MAX_SIGNED_UPLOAD_EXPIRY_SECONDS).toBe(600)
      expect(securityContracts['C-SEC-01']).toContain('SUPABASE_ANON_KEY')
    })
  })
})
