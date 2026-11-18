import { useAuthStore } from '../store/authStore'

/**
 * Error codes and message substrings representing expired, revoked, or invalid sessions.
 */
const SESSION_EXPIRED_INDICATORS = [
  'jwt expired',
  'token has expired',
  'invalid refresh token',
  'pgrst301',
  '401',
  'unauthorized',
  'session expired',
  'authentication required',
  'invalid claim',
  'refresh_token_not_found',
  'token is expired by'
]

/**
 * Determines if a returned error from Supabase RPC, REST, or Auth indicates an expired session.
 */
export function isSessionExpiredError(error: unknown): boolean {
  if (!error) return false

  let message = ''
  if (typeof error === 'string') {
    message = error
  } else if (typeof error === 'object' && error !== null) {
    const err = error as Record<string, unknown>
    message = String(err.message || err.error_description || err.code || err.details || '')
  }

  const normalized = message.toLowerCase()
  return SESSION_EXPIRED_INDICATORS.some(indicator => normalized.includes(indicator))
}

/**
 * Handles session expiry by signing out the user, clearing auth store state,
 * and returning true if an expiry was detected and handled.
 */
export async function handleSessionExpiry(error: unknown): Promise<boolean> {
  if (isSessionExpiredError(error)) {
    try {
      await useAuthStore.getState().signOut()
    } catch {
      // In-memory store fallback if network signout fails
      useAuthStore.setState({ user: null, session: null, profile: null, error: 'Session expired' })
    }
    return true
  }
  return false
}
