import { supabase } from './supabase'
import type { SignedUploadUrlResult } from '../types/database'

export const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'] as const
export type SupportedImageExtension = (typeof SUPPORTED_IMAGE_EXTENSIONS)[number]

/**
 * Validates whether a file extension is supported for upload.
 */
export function isSupportedImageExtension(filename: string): boolean {
  const match = filename.toLowerCase().match(/\.([a-z0-9]+)$/)
  if (!match) return false
  return SUPPORTED_IMAGE_EXTENSIONS.includes(match[1] as SupportedImageExtension)
}

/**
 * Calls the Postgres RPC get_signed_upload_urls to request batch signed PUT upload URLs.
 * Verifies caller is the event owner and enforces 10-minute expiry (C-SEC-04).
 */
export async function getBatchSignedUploadUrls(
  eventId: string,
  filenames: string[]
): Promise<{ urls: SignedUploadUrlResult[]; error: Error | null }> {
  try {
    if (!eventId) {
      throw new Error('Event ID is required')
    }

    if (!filenames || filenames.length === 0) {
      throw new Error('Filenames array cannot be empty')
    }

    if (filenames.length > 500) {
      throw new Error('Batch size exceeds maximum limit of 500 files')
    }

    // Client-side extension pre-validation
    for (const name of filenames) {
      if (!isSupportedImageExtension(name)) {
        throw new Error(
          `Unsupported file extension for "${name}". Allowed extensions: ${SUPPORTED_IMAGE_EXTENSIONS.join(', ')}`
        )
      }
    }

    const { data, error } = await supabase.rpc('get_signed_upload_urls', {
      p_event_id: eventId,
      p_filenames: filenames
    })

    if (error) throw error

    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
    const results = ((data as SignedUploadUrlResult[]) || []).map((item) => {
      // If signed_url is relative, qualify it with supabaseUrl
      let fullUrl = item.signed_url
      if (fullUrl.startsWith('/') && supabaseUrl) {
        fullUrl = `${supabaseUrl.replace(/\/$/, '')}${fullUrl}`
      }
      return {
        ...item,
        signed_url: fullUrl
      }
    })

    return { urls: results, error: null }
  } catch (err: any) {
    return { urls: [], error: err }
  }
}

/**
 * Uploads a single file using a pre-signed PUT URL.
 * Supports optional progress tracking callback.
 */
export async function uploadToSignedUrl(
  signedUrl: string,
  file: File | Blob,
  contentType?: string,
  onProgress?: (progressPercent: number) => void
): Promise<{ success: boolean; error: Error | null }> {
  return new Promise((resolve) => {
    try {
      const xhr = new XMLHttpRequest()
      xhr.open('PUT', signedUrl, true)
      xhr.setRequestHeader('Content-Type', contentType || file.type || 'image/jpeg')

      if (onProgress && xhr.upload) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100)
            onProgress(percent)
          }
        }
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve({ success: true, error: null })
        } else {
          resolve({
            success: false,
            error: new Error(`Upload failed with status ${xhr.status}: ${xhr.statusText}`)
          })
        }
      }

      xhr.onerror = () => {
        resolve({ success: false, error: new Error('Network error during upload') })
      }

      xhr.ontimeout = () => {
        resolve({ success: false, error: new Error('Upload request timed out') })
      }

      xhr.send(file)
    } catch (err: any) {
      resolve({ success: false, error: err })
    }
  })
}

/**
 * Concurrency runner for batch uploads.
 * Enforces C-PERF-01: Maximum 4 simultaneous uploads.
 */
export async function runUploadBatch<T, R>(
  items: T[],
  workerFn: (item: T, index: number) => Promise<R>,
  concurrencyLimit = 4
): Promise<R[]> {
  const cap = Math.min(Math.max(1, concurrencyLimit), 4) // Hard clamp to max 4 (C-PERF-01)
  const results: R[] = new Array(items.length)
  let currentIndex = 0

  async function worker(): Promise<void> {
    while (currentIndex < items.length) {
      const idx = currentIndex++
      const item = items[idx]
      if (item !== undefined) {
        results[idx] = await workerFn(item, idx)
      }
    }
  }

  const workers = Array.from({ length: Math.min(cap, items.length) }, () => worker())
  await Promise.all(workers)
  return results
}
