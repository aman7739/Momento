import { supabase } from './supabase'
import type {
  CloseEventResult,
  ReopenEventResult,
  ArchiveEventResult,
  PurgeEventDataResult,
  CheckExpiredEventsResult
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
 * Manually closes an event (photographer only).
 * Disallows new guest joins and new photo uploads; existing attendees can still access photos.
 */
export async function closeEvent(
  eventId: string
): Promise<{ data: CloseEventResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('close_event', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as CloseEventResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in closeEvent:', error)
    return { data: null, error }
  }
}

/**
 * Reopens a closed event back to active status (photographer only).
 */
export async function reopenEvent(
  eventId: string
): Promise<{ data: ReopenEventResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('reopen_event', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as ReopenEventResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in reopenEvent:', error)
    return { data: null, error }
  }
}

/**
 * Archives an event and enqueues a background cleanup job in public.jobs (photographer only).
 */
export async function archiveEvent(
  eventId: string
): Promise<{ data: ArchiveEventResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('archive_event', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as ArchiveEventResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in archiveEvent:', error)
    return { data: null, error }
  }
}

/**
 * Cascades database row deletions for an event upon expiry or archiving (admin / worker).
 * Deletes matches, embeddings, enrollments, faces, photos. Retains event row in 'archived' state.
 */
export async function purgeEventData(
  eventId: string
): Promise<{ data: PurgeEventDataResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('purge_event_data', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as PurgeEventDataResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in purgeEventData:', error)
    return { data: null, error }
  }
}

/**
 * Scans for expired events past expires_at, sets them to archived, and enqueues cleanup jobs.
 */
export async function checkExpiredEvents(): Promise<{
  data: CheckExpiredEventsResult | null
  error: Error | null
}> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'check_and_enqueue_expired_events'
    )

    if (rpcError) throw rpcError

    const result = rpcData as CheckExpiredEventsResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in checkExpiredEvents:', error)
    return { data: null, error }
  }
}
