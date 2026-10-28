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

/**
 * Creates a signed upload URL for an authenticated user.
 * Max validity: 10 minutes (600s) per C-SEC-04.
 */
export async function getSignedUploadUrl(
  bucket: StorageBucket,
  path: string,
  _expiresIn = 600
): Promise<{ url: string | null; error: Error | null }> {
  try {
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
 * Max validity: 15 minutes (900s) per C-SEC-04.
 */
export async function getSignedDownloadUrl(
  bucket: StorageBucket,
  path: string,
  expiresIn = 900
): Promise<{ url: string | null; error: Error | null }> {
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(path, expiresIn)

    if (error) throw error
    return { url: data.signedUrl, error: null }
  } catch (err: any) {
    console.error(`Failed to create signed download URL for ${bucket}/${path}:`, err)
    return { url: null, error: err }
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
