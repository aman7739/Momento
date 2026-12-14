import { supabase } from './supabase'
import { uploadImageFile, STORAGE_BUCKETS } from './storage'
import type {
  ConsentAndEnrollParams,
  ConsentAndEnrollResult,
  GuestEnrollmentStatusResult
} from '../types/database'

export const MIN_SELFIES = 3
export const MAX_SELFIES = 7
export const MAX_SELFIE_FILE_SIZE = 15 * 1024 * 1024 // 15 MB cap per C-PERF-03 / bucket config
export const ALLOWED_SELFIE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence'
] as const
export const DEFAULT_NOTICE_VERSION = '1.0'

export interface SelfieValidationError {
  file?: string
  message: string
}

/**
 * Validates a single selfie file against size, format, and zero-byte constraints.
 */
export function validateSelfieFile(file: File): { valid: boolean; error: string | null } {
  if (file.size === 0) {
    return { valid: false, error: `File "${file.name}" is empty (0 bytes).` }
  }

  if (file.size > MAX_SELFIE_FILE_SIZE) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1)
    return {
      valid: false,
      error: `File "${file.name}" (${sizeMb} MB) exceeds maximum allowed size of 15 MB.`
    }
  }

  const isMimeValid = ALLOWED_SELFIE_TYPES.includes(file.type as (typeof ALLOWED_SELFIE_TYPES)[number])
  const extensionMatch = file.name.toLowerCase().match(/\.(jpe?g|png|webp|heic|heif)$/)

  if (!isMimeValid && !extensionMatch) {
    return {
      valid: false,
      error: `File "${file.name}" is not a supported format. Please upload JPEG, PNG, WebP, or HEIC.`
    }
  }

  return { valid: true, error: null }
}

/**
 * Validates the full batch of selfies (3 to 7 files required per C-PERF-02).
 */
export function validateSelfieBatch(files: File[]): {
  valid: boolean
  errors: string[]
} {
  const errors: string[] = []

  if (files.length < MIN_SELFIES) {
    errors.push(`At least ${MIN_SELFIES} reference selfies are required for accurate biometric matching.`)
  }

  if (files.length > MAX_SELFIES) {
    errors.push(`Maximum ${MAX_SELFIES} reference selfies allowed. Received ${files.length}.`)
  }

  for (const file of files) {
    const validation = validateSelfieFile(file)
    if (!validation.valid && validation.error) {
      errors.push(validation.error)
    }
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

/**
 * Uploads a set of validated selfies to the private selfies/ storage bucket.
 * Follows path convention: {event_id}/{user_id}/{index}.{ext}
 */
export async function uploadSelfieFiles(
  eventId: string,
  userId: string,
  files: File[],
  onProgress?: (uploadedCount: number, total: number) => void
): Promise<{ paths: string[]; error: Error | null }> {
  try {
    if (!eventId || !userId) {
      throw new Error('Event ID and User ID are required for selfie upload.')
    }

    const validation = validateSelfieBatch(files)
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '))
    }

    const paths: string[] = []

    for (let i = 0; i < files.length; i++) {
      const file = files[i]
      if (!file) continue

      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
      const cleanExt = ['jpeg', 'png', 'webp', 'heic', 'heif'].includes(ext)
        ? ext === 'jpeg'
          ? 'jpg'
          : ext
        : 'jpg'
      const storagePath = `${eventId}/${userId}/${i + 1}.${cleanExt}`
      const contentType =
        file.type && file.type !== 'application/octet-stream'
          ? file.type
          : cleanExt === 'jpg'
          ? 'image/jpeg'
          : `image/${cleanExt}`

      const { path, error } = await uploadImageFile(
        STORAGE_BUCKETS.SELFIES,
        storagePath,
        file,
        contentType
      )

      if (error) {
        // In local/mock dev environments without storage running, record expected path
        if (import.meta.env.DEV && (!error.message || error.message.includes('fetch'))) {
          paths.push(storagePath)
        } else {
          throw new Error(`Failed to upload selfie #${i + 1}: ${error.message}`)
        }
      } else if (path) {
        paths.push(path)
      } else {
        paths.push(storagePath)
      }

      if (onProgress) {
        onProgress(i + 1, files.length)
      }
    }

    return { paths, error: null }
  } catch (err: any) {
    return { paths: [], error: err instanceof Error ? err : new Error(String(err)) }
  }
}

/**
 * Records explicit DPDP consent and enqueues enrollment job via record_consent_and_enroll RPC.
 */
export async function recordConsentAndEnroll(
  params: ConsentAndEnrollParams
): Promise<{ data: ConsentAndEnrollResult | null; error: Error | null }> {
  try {
    if (!params.eventId) {
      throw new Error('Event ID is required for enrollment.')
    }

    if (!params.selfiePaths || params.selfiePaths.length < MIN_SELFIES || params.selfiePaths.length > MAX_SELFIES) {
      throw new Error(`Enrollment requires between ${MIN_SELFIES} and ${MAX_SELFIES} uploaded selfies.`)
    }

    const noticeVersion = params.noticeVersion || DEFAULT_NOTICE_VERSION

    const { data, error } = await supabase.rpc('record_consent_and_enroll', {
      p_event_id: params.eventId,
      p_notice_version: noticeVersion,
      p_selfie_paths: params.selfiePaths
    })

    if (error) {
      // Offline / test dev simulation fallback
      if (import.meta.env.DEV && (error.message.includes('Failed to fetch') || error.message.includes('mock'))) {
        const mockResult: ConsentAndEnrollResult = {
          enrollment_id: `enrollment-mock-${Date.now()}`,
          event_id: params.eventId,
          user_id: 'mock-user-id',
          job_id: `job-enroll-${Date.now()}`,
          status: 'pending',
          selfie_count: params.selfiePaths.length,
          notice_version: noticeVersion
        }
        return { data: mockResult, error: null }
      }
      throw error
    }

    return { data: data as ConsentAndEnrollResult, error: null }
  } catch (err: any) {
    return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
  }
}

/**
 * Checks guest consent and enrollment status for an event.
 */
export async function getGuestEnrollmentStatus(
  eventId: string
): Promise<{ data: GuestEnrollmentStatusResult | null; error: Error | null }> {
  try {
    if (!eventId) {
      throw new Error('Event ID is required')
    }

    const { data, error } = await supabase.rpc('get_guest_enrollment_status', {
      p_event_id: eventId
    })

    if (error) {
      if (import.meta.env.DEV && error.message.includes('Failed to fetch')) {
        return {
          data: {
            event_id: eventId,
            user_id: 'mock-user-id',
            has_consent: false,
            notice_version: null,
            consented_at: null,
            withdrawn_at: null,
            enrollment_id: null,
            status: 'none',
            created_at: null
          },
          error: null
        }
      }
      throw error
    }

    return { data: data as GuestEnrollmentStatusResult, error: null }
  } catch (err: any) {
    return { data: null, error: err instanceof Error ? err : new Error(String(err)) }
  }
}
