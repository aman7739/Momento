import { supabase } from './supabase'
import type { DriveImportRecord, EnqueueDriveImportResult } from '../types/database'

const FOLDER_ID_RE = /^[A-Za-z0-9_-]{10,128}$/
const FOLDER_PATH_RE = /^\/drive\/(?:u\/\d+\/)?(?:mobile\/)?folders\/([A-Za-z0-9_-]{10,128})/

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
 * Extracts and validates a Google Drive folder ID from a shareable https://drive.google.com/ URL.
 * Returns null for invalid, non-Drive, or single-file URLs.
 */
export function extractDriveFolderId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim()
  if (!trimmed || trimmed.length > 2048) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'drive.google.com') {
      return null
    }

    const pathMatch = parsed.pathname.match(FOLDER_PATH_RE)
    if (pathMatch?.[1] && FOLDER_ID_RE.test(pathMatch[1])) {
      return pathMatch[1]
    }

    if (parsed.pathname === '/open' || parsed.pathname === '/folderview') {
      const idParam = parsed.searchParams.get('id')?.trim() || ''
      if (FOLDER_ID_RE.test(idParam)) {
        return idParam
      }
    }

    return null
  } catch {
    return null
  }
}

/**
 * Queues an asynchronous Google Drive folder mapping job for an event.
 * Keeps GOOGLE_DRIVE_API_KEY strictly on the server/worker.
 */
export async function enqueueDriveImport(
  eventId: string,
  driveUrl: string,
  includeSubfolders = false
): Promise<{ result: EnqueueDriveImportResult | null; error: Error | null }> {
  try {
    const folderId = extractDriveFolderId(driveUrl)
    if (!folderId) {
      throw new Error(
        'Please paste a valid Google Drive folder URL (e.g. https://drive.google.com/drive/folders/...)'
      )
    }

    const { data, error } = await supabase.rpc('enqueue_drive_import', {
      p_event_id: eventId,
      p_drive_url: driveUrl.trim(),
      p_include_subfolders: includeSubfolders
    })

    if (error) throw error

    return {
      result: data as EnqueueDriveImportResult,
      error: null
    }
  } catch (err: unknown) {
    return { result: null, error: toError(err) }
  }
}

/**
 * Lists Google Drive import jobs for an event owned by the current photographer.
 */
export async function fetchEventDriveImports(
  eventId: string
): Promise<{ imports: DriveImportRecord[]; error: Error | null }> {
  try {
    const { data, error } = await supabase
      .from('drive_imports')
      .select('*')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(15)

    if (error) throw error

    return {
      imports: (data as DriveImportRecord[]) || [],
      error: null
    }
  } catch (err: unknown) {
    return { imports: [], error: toError(err) }
  }
}

/**
 * Returns the authenticated Supabase Edge Function download proxy endpoint for Drive-backed photos.
 */
export function getDriveProxyDownloadUrl(photoId: string): string {
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || 'http://127.0.0.1:54321').replace(/\/$/, '')
  return `${supabaseUrl}/functions/v1/download-drive-photo?photo_id=${encodeURIComponent(photoId)}`
}
