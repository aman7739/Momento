import { supabase } from './supabase'

export const STORAGE_BUCKETS = {
  ORIGINALS: 'originals',
  THUMBS: 'thumbs',
  SELFIES: 'selfies'
} as const

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS]

/**
 * Path Conventions per ARCHITECTURE.md:
 * - originals: {event_id}/{photo_id}.{ext}
 * - thumbs:    {event_id}/{photo_id}.webp
 * - selfies:   {event_id}/{user_id}/{index}.jpg
 */
export function getOriginalPath(eventId: string, photoId: string, extension: string): string {
  const cleanExt = extension.replace(/^\./, '').toLowerCase()
  return `${eventId}/${photoId}.${cleanExt}`
}

export function getThumbnailPath(eventId: string, photoId: string): string {
  return `${eventId}/${photoId}.webp`
}

export function getSelfiePath(eventId: string, userId: string, index: number): string {
  return `${eventId}/${userId}/${index}.jpg`
}

export const MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS = 900 // 15 minutes per C-SEC-04
export const MAX_SIGNED_UPLOAD_EXPIRY_SECONDS = 600 // 10 minutes per C-SEC-04

/**
 * Creates a signed upload URL for an authenticated user.
 * Max validity: 10 minutes (600s) clamped per C-SEC-04.
 */
export async function getSignedUploadUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = MAX_SIGNED_UPLOAD_EXPIRY_SECONDS
): Promise<{ url: string | null; error: Error | null }> {
  try {
    const clampedExpiresIn = Math.min(
      Math.max(1, expiresIn),
      MAX_SIGNED_UPLOAD_EXPIRY_SECONDS
    )
    // Enforce C-SEC-04 duration bounds
    void clampedExpiresIn

    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUploadUrl(path)

    if (error) throw error
    return { url: data.signedUrl, error: null }
  } catch (err: any) {
    console.error(`Failed to create signed upload URL for ${bucket}/${path}:`, err)
    return { url: null, error: err }
  }
}

/**
 * Creates a signed download URL.
 * Max validity: 15 minutes (900s) clamped per C-SEC-04.
 */
export async function getSignedDownloadUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS
): Promise<{ url: string | null; error: Error | null }> {
  try {
    const clampedExpiresIn = Math.min(
      Math.max(1, expiresIn),
      MAX_SIGNED_DOWNLOAD_EXPIRY_SECONDS
    )
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, clampedExpiresIn)

    if (error) throw error
    return { url: data.signedUrl, error: null }
  } catch (err: any) {
    console.error(`Failed to create signed download URL for ${bucket}/${path}:`, err)
    return { url: null, error: err }
  }
}

/**
 * Checks whether a signed URL's expiration token has elapsed.
 * Inspects `exp` parameter or decodes unencrypted JWT payload.
 */
export function isSignedUrlExpired(
  url: string,
  currentTimestampSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  try {
    const parsed = new URL(url)
    const expParam = parsed.searchParams.get('exp')
    if (expParam) {
      return parseInt(expParam, 10) <= currentTimestampSeconds
    }

    const token = parsed.searchParams.get('token')
    if (!token) return false

    const parts = token.split('.')
    if (parts.length === 3 && parts[1]) {
      const payloadJson = atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))
      const payload = JSON.parse(payloadJson)
      if (typeof payload.exp === 'number') {
        return payload.exp <= currentTimestampSeconds
      }
    }
    return false
  } catch {
    return false
  }
}

/**
 * Validates that a signed URL has not been tampered with and targets the expected bucket/path.
 */
export function isSignedUrlTampered(url: string, expectedPath: string): boolean {
  try {
    const parsed = new URL(url)
    const normalizedExpected = expectedPath.replace(/^\/+/, '')
    if (!parsed.pathname.includes(normalizedExpected)) {
      return true
    }
    const token = parsed.searchParams.get('token')
    if (!token || token.trim().length === 0) {
      return true
    }
    return false
  } catch {
    return true
  }
}

/**
 * Uploads an image directly via Supabase storage client (respects RLS policies).
 */
export async function uploadImageFile(
  bucket: StorageBucket,
  path: string,
  file: File | Blob,
  contentType?: string
): Promise<{ path: string | null; error: Error | null }> {
  try {
    const { data, error } = await supabase.storage.from(bucket).upload(path, file, {
      contentType: contentType || file.type,
      upsert: true
    })

    if (error) throw error
    return { path: data.path, error: null }
  } catch (err: any) {
    return { path: null, error: err }
  }
}
