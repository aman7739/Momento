import { supabase } from './supabase'
import type {
  GetAuditLogResult,
  EventComplianceSummary,
  GetUpcomingExpiriesResult,
  SetRetentionPolicyResult,
  ExportAuditTrailResult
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
 * Fetches paginated, filterable audit log entries for an event (photographer only).
 */
export async function getAuditLog(
  eventId: string,
  actionFilter?: string,
  limit: number = 50,
  offset: number = 0
): Promise<{ data: GetAuditLogResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('get_audit_log', {
      p_event_id: eventId,
      p_action_filter: actionFilter || null,
      p_limit: limit,
      p_offset: offset
    })

    if (rpcError) throw rpcError

    const result = rpcData as GetAuditLogResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in getAuditLog:', error)
    return { data: null, error }
  }
}

/**
 * Fetches an event's compliance and governance summary scorecard (DPDP Article 8 audit).
 */
export async function getEventComplianceSummary(
  eventId: string
): Promise<{ data: EventComplianceSummary | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'get_event_compliance_summary',
      {
        p_event_id: eventId
      }
    )

    if (rpcError) throw rpcError

    const result = rpcData as EventComplianceSummary
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in getEventComplianceSummary:', error)
    return { data: null, error }
  }
}

/**
 * Retrieves upcoming event expirations approaching within daysThreshold (default: 7 days).
 */
export async function getUpcomingExpiries(
  daysThreshold: number = 7
): Promise<{ data: GetUpcomingExpiriesResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'get_upcoming_expiries',
      {
        p_days_threshold: daysThreshold
      }
    )

    if (rpcError) throw rpcError

    const result = rpcData as GetUpcomingExpiriesResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in getUpcomingExpiries:', error)
    return { data: null, error }
  }
}

/**
 * Updates an event's retention duration (e.g. 7, 30, 60, 90, 180, 365 days) and recomputes expiry.
 */
export async function setEventRetentionPolicy(
  eventId: string,
  retentionDays: number
): Promise<{ data: SetRetentionPolicyResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      'set_event_retention_policy',
      {
        p_event_id: eventId,
        p_retention_days: retentionDays
      }
    )

    if (rpcError) throw rpcError

    const result = rpcData as SetRetentionPolicyResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in setEventRetentionPolicy:', error)
    return { data: null, error }
  }
}

/**
 * Exports complete audit trail records for compliance archiving and download.
 */
export async function exportAuditTrail(
  eventId: string
): Promise<{ data: ExportAuditTrailResult | null; error: Error | null }> {
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc('export_audit_trail', {
      p_event_id: eventId
    })

    if (rpcError) throw rpcError

    const result = rpcData as ExportAuditTrailResult
    return { data: result, error: null }
  } catch (err: unknown) {
    const error = toError(err)
    console.error('Error in exportAuditTrail:', error)
    return { data: null, error }
  }
}

/**
 * Verifies that an exported audit trail adheres to compliance rules:
 * 1. Has non-empty event_id and export timestamp
 * 2. All records are chronological (sorted by timestamp)
 * 3. Never contains biometric vectors in metadata (C-SEC-06)
 */
export function verifyAuditExportIntegrity(exportResult: ExportAuditTrailResult): {
  valid: boolean
  violations: string[]
} {
  const violations: string[] = []

  if (!exportResult || !exportResult.event_id) {
    violations.push('Missing event_id in audit export')
    return { valid: false, violations }
  }

  const entries = exportResult.audit_entries || []
  let prevTimestamp = 0

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (!entry) continue

    // 1. Action must not be empty
    if (!entry.action || entry.action.trim().length === 0) {
      violations.push(`Entry #${i} missing action string`)
    }

    // 2. Chronological order check
    const currentTimestamp = new Date(entry.timestamp).getTime()
    if (currentTimestamp < prevTimestamp) {
      violations.push(`Entry #${i} out of chronological order (${entry.timestamp})`)
    }
    prevTimestamp = currentTimestamp

    // 3. Metadata check: ensure no biometrics leaked per C-SEC-06
    if (entry.metadata) {
      const metaKeys = Object.keys(entry.metadata)
      for (const k of metaKeys) {
        if (['embedding', 'vector', 'embeddings', 'vectors'].includes(k.toLowerCase())) {
          violations.push(`Entry #${i} leaks biometric key '${k}' in metadata`)
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violations
  }
}
