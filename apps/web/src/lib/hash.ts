import { supabase } from './supabase'

/**
 * Converts an ArrayBuffer to a 64-character lowercase hex string.
 */
export function bufferToHex(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  const hexParts: string[] = new Array(bytes.length)
  for (let i = 0; i < bytes.length; i++) {
    hexParts[i] = bytes[i]!.toString(16).padStart(2, '0')
  }
  return hexParts.join('')
}

/**
 * Safely reads a File or Blob into an ArrayBuffer across browser and test environments.
 */
export async function getFileArrayBuffer(file: File | Blob): Promise<ArrayBuffer> {
  if (typeof file.arrayBuffer === 'function') {
    return await file.arrayBuffer()
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error || new Error('Failed to read file as ArrayBuffer'))
    reader.readAsArrayBuffer(file)
  })
}

/**
 * Computes the SHA-256 hex digest of a File or Blob in the browser using the Web Crypto API.
 */
export async function computeFileSHA256(file: File | Blob): Promise<string> {
  const arrayBuffer = await getFileArrayBuffer(file)
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer)
  return bufferToHex(hashBuffer)
}

/**
 * Computes SHA-256 hashes for an array of files with concurrency control to prevent freezing the main thread.
 */
export async function computeBatchSHA256(
  files: File[],
  concurrency = 4,
  onProgress?: (completed: number, total: number) => void
): Promise<{ file: File; hash: string }[]> {
  const results: { file: File; hash: string }[] = new Array(files.length)
  let currentIndex = 0
  let completedCount = 0

  async function worker(): Promise<void> {
    while (currentIndex < files.length) {
      const idx = currentIndex++
      const file = files[idx]
      if (file) {
        const hash = await computeFileSHA256(file)
        results[idx] = { file, hash }
        completedCount++
        if (onProgress) {
          onProgress(completedCount, files.length)
        }
      }
    }
  }

  const workerCount = Math.min(Math.max(1, concurrency), files.length)
  const workers = Array.from({ length: workerCount }, () => worker())
  await Promise.all(workers)

  return results
}

/**
 * Queries the database to find which SHA-256 hashes already exist in the specified event.
 * Tries the check_existing_hashes RPC first, falling back to direct table query.
 */
export async function checkExistingEventHashes(
  eventId: string,
  hashes: string[]
): Promise<{ existingHashes: Set<string>; error: Error | null }> {
  try {
    if (!eventId) {
      throw new Error('Event ID is required')
    }

    if (!hashes || hashes.length === 0) {
      return { existingHashes: new Set(), error: null }
    }

    // Deduplicate input hashes array
    const uniqueInputHashes = Array.from(new Set(hashes))

    // Attempt RPC call
    const { data, error: rpcErr } = await supabase.rpc('check_existing_hashes', {
      p_event_id: eventId,
      p_hashes: uniqueInputHashes
    })

    if (!rpcErr && data) {
      const existing = new Set<string>(
        (data as { sha256_hash: string }[]).map((row) => row.sha256_hash)
      )
      return { existingHashes: existing, error: null }
    }

    // Fallback: Query photos table directly (allowed for event owner by RLS)
    const { data: tableData, error: tableErr } = await supabase
      .from('photos')
      .select('sha256_hash')
      .eq('event_id', eventId)
      .in('sha256_hash', uniqueInputHashes)

    if (tableErr) throw tableErr

    const existing = new Set<string>(
      (tableData as { sha256_hash: string }[] || []).map((row) => row.sha256_hash)
    )
    return { existingHashes: existing, error: null }
  } catch (err: any) {
    return { existingHashes: new Set(), error: err }
  }
}
