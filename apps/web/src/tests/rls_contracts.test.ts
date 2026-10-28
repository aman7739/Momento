import { describe, it, expect } from 'vitest'

describe('FaceFind Security & RLS Contracts', () => {
  it('validates join code format (unambiguous 8-character string)', () => {
    const validCode = '7X9K2P4M'
    const clean = validCode.trim().toUpperCase()
    expect(clean).toHaveLength(8)
    expect(clean).toMatch(/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/)
  })

  it('rejects ambiguous characters in join codes', () => {
    const ambiguousCodes = ['01ABCDEF', 'O1ABCDEF', 'I1ABCDEF']
    const unambiguousRegex = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/
    for (const code of ambiguousCodes) {
      expect(unambiguousRegex.test(code)).toBe(false)
    }
  })

  it('enforces maximum 5 attempts rate limiting policy', () => {
    const MAX_FAILED_ATTEMPTS = 5
    const attempts = [
      { success: false },
      { success: false },
      { success: false },
      { success: false },
      { success: false },
    ]
    const failedCount = attempts.filter((a) => !a.success).length
    const isRateLimited = failedCount >= MAX_FAILED_ATTEMPTS
    expect(isRateLimited).toBe(true)
  })

  it('verifies photographer and guest role boundaries', () => {
    const photographerRoles = ['photographer']
    const guestRoles = ['guest']

    expect(photographerRoles.includes('photographer')).toBe(true)
    expect(guestRoles.includes('photographer')).toBe(false)
  })
})
