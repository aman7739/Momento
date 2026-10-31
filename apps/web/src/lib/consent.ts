import { supabase } from './supabase'
import type {
  WithdrawConsentResult,
  DeletionVerificationResult,
  LeaveEventResult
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
 * Executes biometric consent withdrawal for an event (FLOW.md Flow 8 & C-PRIV-03).
 * Permanently deletes facial vector embeddings and all photo match references.
 */
export async function withdrawConsent(
  eventId: string
): Promise<{ data: WithdrawConsentResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('withdraw_consent', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as WithdrawConsentResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in withdrawConsent:', error)
    return { data: null, error }
  }
}

/**
 * Runs independent deletion verification query (ROLLBACK.md §6 & FLOW.md Flow 8).
 * Confirms zero residual vectors or match rows remain in the database for the user.
 */
export async function verifyDataDeletion(
  eventId: string,
  userId?: string
): Promise<{ data: DeletionVerificationResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('verify_deletion', {
      p_event_id: eventId,
      p_user_id: userId ?? null
    })

    if (rpcError) throw rpcError

    const result = rpcData as DeletionVerificationResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in verifyDataDeletion:', error)
    return { data: null, error }
  }
}

/**
 * Allows a guest to leave an event, auto-purging biometric consent and data if previously enrolled (FEATURE.md §9).
 */
export async function leaveEvent(
  eventId: string
): Promise<{ data: LeaveEventResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('leave_event', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as LeaveEventResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in leaveEvent:', error)
    return { data: null, error }
  }
}
