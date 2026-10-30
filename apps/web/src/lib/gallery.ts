import { supabase } from './supabase'
import { getSignedDownloadUrl, STORAGE_BUCKETS } from './storage'
import type {
  GetMyPhotosResult,
  MyPhotoItem,
  PhotoDownloadAccessResult,
  PhotoDownloadUrlResult,
  ReportNotMeResult,
  SubmitInquiryResult
} from '../types/database'

export const SIGNED_URL_EXPIRY_SECONDS = 900 // 15 minutes per C-SEC-04

/**
 * Fetches the guest's matched photos for an event with 15-minute signed thumbnail URLs.
 * Strictly filters to 'auto' and 'accepted' matches (C-SEC-06 & DATA.md §1.9).
 * Never exposes embeddings or similarity scores.
 */
export async function fetchMyPhotos(
  eventId: string,
  cursor: string | null = null,
  limit: number = 20
): Promise<{ data: GetMyPhotosResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_my_photos', {
      p_event_id: eventId,
      p_cursor: cursor,
      p_limit: limit
    })

    if (rpcError) throw rpcError

    const rawResult = rpcData as {
      photos: Array<{
        match_id: string
        photo_id: string
        storage_path: string
        thumbnail_path: string
        status: 'auto' | 'accepted'
        created_at: string
        photo_created_at?: string
        width?: number | null
        height?: number | null
      }>
      next_cursor: string | null
      has_more: boolean
      total_count: number
      error?: string
    }

    if (!rawResult || !Array.isArray(rawResult.photos)) {
      return {
        data: {
          photos: [],
          next_cursor: null,
          has_more: false,
          total_count: 0
        },
        error: null
      }
    }

    // Attach signed thumbnail URLs with 15-minute expiry per C-SEC-04
    const expiryTimestamp = new Date(Date.now() + SIGNED_URL_EXPIRY_SECONDS * 1000).toISOString()
    const photosWithUrls: MyPhotoItem[] = await Promise.all(
      rawResult.photos.map(async (p) => {
        const { url } = await getSignedDownloadUrl(
          STORAGE_BUCKETS.THUMBS,
          p.thumbnail_path,
          SIGNED_URL_EXPIRY_SECONDS
        )

        return {
          match_id: p.match_id,
          photo_id: p.photo_id,
          storage_path: p.storage_path,
          thumbnail_path: p.thumbnail_path,
          thumbnail_url: url || p.thumbnail_path,
          thumbnail_expires_at: expiryTimestamp,
          status: p.status,
          created_at: p.created_at,
          photo_created_at: p.photo_created_at,
          width: p.width,
          height: p.height
        }
      })
    )

    return {
      data: {
        photos: photosWithUrls,
        next_cursor: rawResult.next_cursor,
        has_more: rawResult.has_more,
        total_count: rawResult.total_count,
        error: rawResult.error
      },
      error: null
    }
  } catch (err: any) {
    console.error('Error in fetchMyPhotos:', err)
    return { data: null, error: err }
  }
}

/**
 * Obtains a 15-minute signed URL for the original high-resolution photo.
 * Verifies access via RPC before creating the signed download URL (FLOW.md Flow 6).
 */
export async function getPhotoDownloadUrl(
  photoId: string
): Promise<{ data: PhotoDownloadUrlResult | null; error: Error | null }> {
  try {
    const { data: accessData, error: accessError } = await supabase.rpc(
      'get_photo_download_access',
      { p_photo_id: photoId }
    )

    if (accessError) throw accessError

    const access = accessData as PhotoDownloadAccessResult
    if (!access.allowed || !access.storage_path) {
      throw new Error(access.error || 'Access to photo download denied')
    }

    const { url, error: signError } = await getSignedDownloadUrl(
      STORAGE_BUCKETS.ORIGINALS,
      access.storage_path,
      SIGNED_URL_EXPIRY_SECONDS
    )

    if (signError || !url) {
      throw signError || new Error('Failed to generate signed download URL')
    }

    const expiryTimestamp = new Date(Date.now() + SIGNED_URL_EXPIRY_SECONDS * 1000).toISOString()

    return {
      data: {
        photo_id: photoId,
        original_url: url,
        expires_at: expiryTimestamp
      },
      error: null
    }
  } catch (err: any) {
    console.error('Error in getPhotoDownloadUrl:', err)
    return { data: null, error: err }
  }
}

/**
 * Reports a false positive match ("Not me"), transitioning match status to 'rejected'
 * and recording source as 'guest_report' (FLOW.md Flow 6).
 */
export async function reportMatchNotMe(
  matchId: string
): Promise<{ data: ReportNotMeResult | null; error: Error | null }> {
  try {
    const { data, error } = await supabase.rpc('report_match_not_me', {
      p_match_id: matchId
    })

    if (error) throw error

    return {
      data: data as ReportNotMeResult,
      error: null
    }
  } catch (err: any) {
    console.error('Error in reportMatchNotMe:', err)
    return { data: null, error: err }
  }
}

/**
 * Downloads a batch of matched photos using 15-minute signed URLs.
 * Sequential execution with brief inter-download pause avoids browser popup blocking.
 */
export async function downloadBatchPhotos(
  photoIds: string[],
  onProgress?: (completed: number, total: number) => void
): Promise<{ successful: number; failed: number }> {
  let successful = 0
  let failed = 0
  const total = photoIds.length

  for (let i = 0; i < total; i++) {
    const photoId = photoIds[i]
    if (!photoId) continue

    try {
      const { data, error } = await getPhotoDownloadUrl(photoId)
      if (error || !data?.original_url) {
        failed++
      } else {
        // Trigger browser download via anchor element if in browser environment
        if (typeof document !== 'undefined') {
          const a = document.createElement('a')
          a.href = data.original_url
          a.download = `photo_${photoId}.jpg`
          a.target = '_blank'
          a.rel = 'noopener noreferrer'
          document.body.appendChild(a)
          a.click()
          document.body.removeChild(a)
        }
        successful++
      }
    } catch {
      failed++
    }

    if (onProgress) {
      onProgress(successful + failed, total)
    }

    // Small delay between downloads to prevent browser throttling
    if (i < total - 1) {
      await new Promise((resolve) => setTimeout(resolve, 250))
    }
  }

  return { successful, failed }
}

/**
 * Submits a guest feedback or "missing photo" inquiry to the event photographer (FEATURE.md §7).
 */
export async function submitGuestInquiry(
  eventId: string,
  inquiryType: string = 'missing_photo',
  message?: string
): Promise<{ data: SubmitInquiryResult | null; error: Error | null }> {
  try {
    const { data, error } = await supabase.rpc('submit_guest_inquiry', {
      p_event_id: eventId,
      p_inquiry_type: inquiryType,
      p_message: message || null
    })

    if (error) throw error

    return {
      data: data as SubmitInquiryResult,
      error: null
    }
  } catch (err: any) {
    console.error('Error in submitGuestInquiry:', err)
    return { data: null, error: err }
  }
}

