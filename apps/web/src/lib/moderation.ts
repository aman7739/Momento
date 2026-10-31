import { supabase } from './supabase'
import { getSignedDownloadUrl, STORAGE_BUCKETS } from './storage'
import { SIGNED_URL_EXPIRY_SECONDS } from './gallery'
import type {
  GetReviewQueueResult,
  ModerateMatchResult,
  ReviewQueueItem
} from '../types/database'

function toError(err: unknown): Error {
  if (err instanceof Error) return err
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message: unknown }).message === 'string'
  ) {
    return new Error((err as { message: string }).message)
  }
  return new Error(String(err))
}

/**
 * Fetches the review queue for an event with 15-minute signed thumbnail URLs.
 * Strictly available to the event owner (photographer).
 */
export async function fetchReviewQueue(
  eventId: string,
  limit: number = 50,
  offset: number = 0
): Promise<{ data: GetReviewQueueResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_review_queue', {
      p_event_id: eventId,
      p_limit: limit,
      p_offset: offset
    })

    if (rpcError) throw rpcError

    const rawResult = rpcData as {
      items: ReviewQueueItem[]
      total_count: number
      event_id: string
      error?: string
    }

    if (!rawResult || !Array.isArray(rawResult.items)) {
      return {
        data: {
          items: [],
          total_count: 0,
          event_id: eventId
        },
        error: null
      }
    }

    // Attach signed thumbnail URLs with 15-minute expiry per C-SEC-04
    const itemsWithUrls: ReviewQueueItem[] = await Promise.all(
      rawResult.items.map(async (item) => {
        const { url } = await getSignedDownloadUrl(
          STORAGE_BUCKETS.THUMBS,
          item.thumbnail_path,
          SIGNED_URL_EXPIRY_SECONDS
        )

        return {
          ...item,
          thumbnail_url: url || item.thumbnail_path
        }
      })
    )

    return {
      data: {
        items: itemsWithUrls,
        total_count: rawResult.total_count,
        event_id: eventId,
        error: rawResult.error
      },
      error: null
    }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in fetchReviewQueue:', error)
    return { data: null, error }
  }
}

/**
 * Moderates an uncertain match by accepting or rejecting it.
 * Transitions match status and records an audit log entry.
 */
export async function moderateMatch(
  matchId: string,
  action: 'accept' | 'reject',
  notes?: string
): Promise<{ data: ModerateMatchResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('moderate_match', {
      p_match_id: matchId,
      p_action: action,
      p_notes: notes ?? null
    })

    if (rpcError) throw rpcError

    const result = rpcData as ModerateMatchResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in moderateMatch:', error)
    return { data: null, error }
  }
}

/**
 * Returns the count of pending review matches for an event.
 */
export async function fetchReviewQueueCount(
  eventId: string
): Promise<{ count: number; error: Error | null }> {
  try {
    const { data, error } = await supabase.rpc('get_review_queue_count', {
      p_event_id: eventId
    })

    if (error) throw error

    return { count: typeof data === 'number' ? data : 0, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in fetchReviewQueueCount:', error)
    return { count: 0, error }
  }
}

