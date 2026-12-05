export function getInviteShareUrl(plainCode: string): string {
  const browserOrigin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? window.location.origin
      : undefined
  const configuredOrigin = import.meta.env.VITE_APP_URL as string | undefined
  const origin =
    browserOrigin ||
    (configuredOrigin && configuredOrigin.trim()) ||
    'https://momento-e.vercel.app'
  return `${origin.replace(/\/$/, '')}/join?code=${encodeURIComponent(plainCode)}`
}

export function saveSessionInviteCode(eventId: string, plainCode: string): void {
  try {
    sessionStorage.setItem(`momento_invite_code_${eventId}`, plainCode)
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getSessionInviteCode(eventId: string): string | null {
  try {
    return sessionStorage.getItem(`momento_invite_code_${eventId}`)
  } catch {
    return null
  }
}
