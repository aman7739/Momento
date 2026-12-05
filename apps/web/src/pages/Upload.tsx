import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Upload as UploadIcon,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Trash2,
  Calendar,
  Copy
} from 'lucide-react'
import { useEvent } from '../hooks/useEvent'
import { UploadDropzone } from '../components/UploadDropzone'
import { ProgressBar } from '../components/ProgressBar'
import {
  getBatchSignedUploadUrls,
  uploadToSignedUrl,
  runUploadBatch,
  completePhotoUpload
} from '../lib/upload'
import {
  computeFileSHA256,
  checkExistingEventHashes
} from '../lib/hash'

export interface UploadQueueItem {
  id: string
  file: File
  name: string
  size: number
  status:
    | 'pending'
    | 'hashing'
    | 'duplicate'
    | 'requesting_url'
    | 'uploading'
    | 'recording'
    | 'done'
    | 'failed'
  progress: number
  error?: string
  signedUrl?: string
  photoId?: string
  storagePath?: string
  hash?: string
  retryCount: number
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const Upload: React.FC = () => {
  const { id: eventId } = useParams<{ id: string }>()
  const { currentEvent, loading: eventLoading, error: eventError, fetchEvent } = useEvent()

  const [queue, setQueue] = useState<UploadQueueItem[]>([])
  const [isUploading, setIsUploading] = useState(false)
  const [globalError, setGlobalError] = useState<string | null>(null)

  useEffect(() => {
    if (eventId) {
      fetchEvent(eventId)
    }
  }, [eventId, fetchEvent])

  const counts = useMemo(() => {
    const total = queue.length
    const done = queue.filter((i) => i.status === 'done').length
    const duplicates = queue.filter((i) => i.status === 'duplicate').length
    const hashing = queue.filter((i) => i.status === 'hashing').length
    const uploading = queue.filter(
      (i) => i.status === 'uploading' || i.status === 'requesting_url'
    ).length
    const failed = queue.filter((i) => i.status === 'failed').length
    const pending = queue.filter((i) => i.status === 'pending').length
    return { total, done, duplicates, hashing, uploading, failed, pending }
  }, [queue])

  const overallProgress = useMemo(() => {
    if (queue.length === 0) return 0
    // Duplicates and done count as 100% processed for batch bar
    const totalProgress = queue.reduce((sum, item) => {
      if (item.status === 'duplicate' || item.status === 'done') return sum + 100
      return sum + item.progress
    }, 0)
    return Math.round(totalProgress / queue.length)
  }, [queue])

  const handleFilesSelected = useCallback((files: File[]) => {
    setQueue((prev) => {
      const existingKeys = new Set(prev.map((i) => `${i.name}-${i.size}`))
      const newItems: UploadQueueItem[] = []

      for (const file of files) {
        const key = `${file.name}-${file.size}`
        if (!existingKeys.has(key)) {
          existingKeys.add(key)
          newItems.push({
            id: `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`,
            file,
            name: file.name,
            size: file.size,
            status: 'pending',
            progress: 0,
            retryCount: 0
          })
        }
      }

      return [...prev, ...newItems]
    })
    setGlobalError(null)
  }, [])

  const removeQueueItem = useCallback((id: string) => {
    setQueue((prev) => prev.filter((i) => i.id !== id))
  }, [])

  const clearCompleted = useCallback(() => {
    setQueue((prev) => prev.filter((i) => i.status !== 'done'))
  }, [])

  const clearDuplicates = useCallback(() => {
    setQueue((prev) => prev.filter((i) => i.status !== 'duplicate'))
  }, [])

  const clearAll = useCallback(() => {
    if (!isUploading) {
      setQueue([])
    }
  }, [isUploading])

  const processUploadQueue = useCallback(
    async (itemsToProcess: UploadQueueItem[]) => {
      if (!eventId || itemsToProcess.length === 0) return

      setIsUploading(true)
      setGlobalError(null)

      try {
        // ================================================================
        // PHASE 1: Compute SHA-256 for all unhashed items (Day 11)
        // ================================================================
        const itemsNeedingHash = itemsToProcess.filter((i) => !i.hash)
        const computedHashMap = new Map<string, string>()

        if (itemsNeedingHash.length > 0) {
          const hashingIds = new Set(itemsNeedingHash.map((i) => i.id))
          setQueue((prev) =>
            prev.map((i) => (hashingIds.has(i.id) ? { ...i, status: 'hashing' } : i))
          )

          // Concurrently compute hashes (up to 4 at a time to keep UI responsive)
          await runUploadBatch(
            itemsNeedingHash,
            async (item) => {
              const hash = await computeFileSHA256(item.file)
              computedHashMap.set(item.id, hash)
              setQueue((prev) =>
                prev.map((i) =>
                  i.id === item.id ? { ...i, hash, status: 'pending' } : i
                )
              )
            },
            4
          )
        }

        // ================================================================
        // PHASE 2: Duplicate Detection (In-Batch & Server-Side per Day 11)
        // ================================================================
        // Collect latest items with their hashes
        const itemsWithHashes = itemsToProcess.map((item) => ({
          ...item,
          hash: item.hash || computedHashMap.get(item.id) || ''
        }))

        // Collect unique hashes to check on server
        const hashesToCheck = Array.from(
          new Set(itemsWithHashes.map((i) => i.hash).filter((h) => h.length === 64))
        )

        const { existingHashes, error: checkErr } = await checkExistingEventHashes(
          eventId,
          hashesToCheck
        )

        if (checkErr) {
          console.warn('Hash check fallback warning:', checkErr)
        }

        // Detect in-batch duplicates as well as server duplicates
        const seenBatchHashes = new Set<string>()
        const duplicateIds = new Set<string>()

        for (const item of itemsWithHashes) {
          if (!item.hash) continue

          const isServerDuplicate = existingHashes.has(item.hash)
          const isBatchDuplicate = seenBatchHashes.has(item.hash)

          if (isServerDuplicate || isBatchDuplicate) {
            duplicateIds.add(item.id)
          } else {
            seenBatchHashes.add(item.hash)
          }
        }

        // Mark duplicates in the queue
        if (duplicateIds.size > 0) {
          setQueue((prev) =>
            prev.map((i) =>
              duplicateIds.has(i.id)
                ? {
                    ...i,
                    status: 'duplicate',
                    progress: 100,
                    error: 'Duplicate photo: already exists in this event'
                  }
                : i
            )
          )
        }

        // ================================================================
        // PHASE 3: Proceed with unique non-duplicate files
        // ================================================================
        const uniqueReadyItems = itemsWithHashes.filter(
          (item) => !duplicateIds.has(item.id) && item.status !== 'done'
        )

        if (uniqueReadyItems.length === 0) {
          // All items were duplicates
          return
        }

        // Request signed URLs for unique items needing them
        const needUrls = uniqueReadyItems.filter((item) => !item.signedUrl)
        const urlMap = new Map<string, { photo_id: string; signed_url: string; storage_path: string }>()

        if (needUrls.length > 0) {
          const needIds = new Set(needUrls.map((i) => i.id))
          setQueue((prev) =>
            prev.map((i) =>
              needIds.has(i.id) ? { ...i, status: 'requesting_url', error: undefined } : i
            )
          )

          const filenames = needUrls.map((i) => i.name)
          const { urls, error: rpcError } = await getBatchSignedUploadUrls(eventId, filenames)

          if (rpcError) {
            setQueue((prev) =>
              prev.map((i) =>
                needIds.has(i.id)
                  ? { ...i, status: 'failed', error: rpcError.message || 'Failed to get upload URL' }
                  : i
              )
            )
            throw rpcError
          }

          urls.forEach((u) => {
            urlMap.set(u.filename, {
              photo_id: u.photo_id,
              signed_url: u.signed_url,
              storage_path: u.storage_path
            })
          })

          setQueue((prev) =>
            prev.map((i) => {
              if (needIds.has(i.id)) {
                const match = urlMap.get(i.name)
                if (match) {
                  return {
                    ...i,
                    signedUrl: match.signed_url,
                    photoId: match.photo_id,
                    storagePath: match.storage_path,
                    status: 'pending'
                  }
                }
              }
              return i
            })
          )
        }

        // Upload files concurrently with concurrency cap 4 (C-PERF-01)
        const finalUploadItems = uniqueReadyItems.map((item) => {
          const match = urlMap.get(item.name)
          if (match && (!item.signedUrl || !item.storagePath)) {
            return {
              ...item,
              signedUrl: match.signed_url,
              photoId: match.photo_id,
              storagePath: match.storage_path
            }
          }
          const current = queue.find((q) => q.id === item.id) || item
          return current
        })

        await runUploadBatch(
          finalUploadItems,
          async (item) => {
            if (!item.signedUrl) {
              setQueue((prev) =>
                prev.map((i) =>
                  i.id === item.id ? { ...i, status: 'failed', error: 'Missing signed upload URL' } : i
                )
              )
              return
            }

            setQueue((prev) =>
              prev.map((i) => (i.id === item.id ? { ...i, status: 'uploading', progress: 0 } : i))
            )

            const { success, error } = await uploadToSignedUrl(
              item.signedUrl,
              item.file,
              item.file.type,
              (pct) => {
                setQueue((prev) =>
                  prev.map((i) => (i.id === item.id ? { ...i, progress: pct } : i))
                )
              }
            )

            if (success) {
              setQueue((prev) =>
                prev.map((i) =>
                  i.id === item.id ? { ...i, status: 'recording', progress: 100 } : i
                )
              )

              // Day 12: Record photo row in database and enqueue 'detect' job
              const photoId = item.photoId || urlMap.get(item.name)?.photo_id
              const storagePath = item.storagePath || urlMap.get(item.name)?.storage_path
              const hash = item.hash

              if (photoId && storagePath && hash) {
                const { error: completeErr } = await completePhotoUpload({
                  photoId,
                  eventId,
                  storagePath,
                  sha256Hash: hash
                })

                if (completeErr) {
                  setQueue((prev) =>
                    prev.map((i) =>
                      i.id === item.id
                        ? {
                            ...i,
                            status: 'failed',
                            error: completeErr.message || 'Failed to record photo in database',
                            retryCount: i.retryCount + 1
                          }
                        : i
                    )
                  )
                  return
                }
              }

              setQueue((prev) =>
                prev.map((i) =>
                  i.id === item.id
                    ? { ...i, status: 'done', progress: 100, error: undefined }
                    : i
                )
              )
            } else {
              setQueue((prev) =>
                prev.map((i) =>
                  i.id === item.id
                    ? {
                        ...i,
                        status: 'failed',
                        error: error?.message || 'Upload failed',
                        retryCount: i.retryCount + 1
                      }
                    : i
                )
              )
            }
          },
          4
        )
      } catch (err: any) {
        setGlobalError(err.message || 'An error occurred during upload')
      } finally {
        setIsUploading(false)
      }
    },
    [eventId, queue]
  )

  const handleStartUpload = () => {
    const pendingItems = queue.filter(
      (i) => i.status === 'pending' || i.status === 'failed'
    )
    if (pendingItems.length > 0) {
      processUploadQueue(pendingItems)
    }
  }

  const handleRetryFailed = () => {
    const failedItems = queue.filter((i) => i.status === 'failed')
    if (failedItems.length > 0) {
      const failedIds = new Set(failedItems.map((i) => i.id))
      setQueue((prev) =>
        prev.map((i) => (failedIds.has(i.id) ? { ...i, status: 'pending', progress: 0 } : i))
      )
      processUploadQueue(failedItems)
    }
  }

  const handleRetrySingle = (id: string) => {
    const item = queue.find((i) => i.id === id)
    if (item) {
      setQueue((prev) =>
        prev.map((i) => (i.id === id ? { ...i, status: 'pending', progress: 0 } : i))
      )
      processUploadQueue([item])
    }
  }

  if (eventLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm text-text-muted font-mono">Loading event details...</p>
      </div>
    )
  }

  if (eventError || !currentEvent) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16">
        <div className="bg-surface border border-danger/30 rounded-2xl p-8 text-center max-w-md mx-auto">
          <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
          <h2 className="text-lg font-bold text-text-primary mb-2">Event Not Found</h2>
          <p className="text-sm text-text-muted mb-6">
            {eventError || 'Unable to load event details or you do not have permission to view this event.'}
          </p>
          <Link
            to="/events"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent hover:bg-accent-hover text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Events
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 md:py-10">
      {/* Navigation & Event Header */}
      <div className="mb-6">
        <Link
          to={`/events/${currentEvent.id}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors mb-4"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Event</span>
        </Link>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="px-2 py-0.5 rounded-md text-xs font-mono border bg-accent/10 border-accent/25 text-accent">
                Bulk upload
              </span>
              <span className="text-xs text-text-muted font-mono flex items-center gap-1 tabular-figures">
                <Calendar className="w-3.5 h-3.5" strokeWidth={1.5} />
                {currentEvent.event_date || 'No date set'}
              </span>
            </div>
            <h1 className="text-2xl md:text-3xl font-medium text-text-primary">
              {currentEvent.name}
            </h1>
          </div>

          {/* Quick Metrics */}
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-text-muted font-mono bg-surface px-3 py-1.5 rounded-xl border border-border">
              Total: <strong className="text-text-primary">{counts.total}</strong>
            </span>
            {counts.done > 0 && (
              <span className="text-xs text-success font-mono bg-success/10 px-3 py-1.5 rounded-xl border border-success/30">
                Uploaded: <strong>{counts.done}</strong>
              </span>
            )}
            {counts.duplicates > 0 && (
              <span className="text-xs text-warning font-mono bg-warning/10 px-3 py-1.5 rounded-xl border border-warning/30">
                Duplicates: <strong>{counts.duplicates}</strong>
              </span>
            )}
            {counts.failed > 0 && (
              <span className="text-xs text-danger font-mono bg-danger/10 px-3 py-1.5 rounded-xl border border-danger/30">
                Failed: <strong>{counts.failed}</strong>
              </span>
            )}
          </div>
        </div>
      </div>

      {globalError && (
        <div className="mb-6 flex items-start gap-3 p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-sm">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="font-semibold">Upload Error</p>
            <p className="text-xs text-danger/90">{globalError}</p>
          </div>
          <button
            onClick={() => setGlobalError(null)}
            className="text-danger hover:text-danger/70 font-bold ml-2"
          >
            ×
          </button>
        </div>
      )}

      {/* Duplicates Summary Banner (Day 11) */}
      {counts.duplicates > 0 && (
        <div
          data-testid="duplicates-summary-banner"
          className="mb-6 flex items-center justify-between gap-3 p-4 rounded-xl bg-warning/10 border border-warning/30 text-warning text-xs md:text-sm"
        >
          <div className="flex items-center gap-2.5">
            <Copy className="w-4 h-4 shrink-0" />
            <span>
              <strong>{counts.duplicates} duplicate photo{counts.duplicates > 1 ? 's' : ''}</strong> skipped — already uploaded to this event.
            </span>
          </div>
          <button
            type="button"
            onClick={clearDuplicates}
            className="px-3 py-1.5 rounded-lg bg-warning/20 hover:bg-warning/30 text-warning font-semibold text-xs transition-colors shrink-0"
          >
            Remove Duplicates
          </button>
        </div>
      )}

      {/* Dropzone */}
      <div className="mb-8">
        <UploadDropzone
          onFilesSelected={handleFilesSelected}
          onFilesRejected={(rejected) => {
            const msgs = rejected.map((r) => r.reason).join(' ')
            setGlobalError(msgs)
          }}
          disabled={isUploading}
        />
      </div>

      {/* Queue Section */}
      {queue.length > 0 && (
        <div className="bg-surface border border-border rounded-2xl p-6 shadow-sm">
          {/* Queue Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/80">
            <div>
              <h2 className="text-base font-bold text-text-primary flex items-center gap-2">
                <UploadIcon className="w-4 h-4 text-accent" />
                Upload Queue ({counts.total})
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                {counts.done} uploaded, {counts.duplicates} duplicates, {counts.pending} pending ({overallProgress}%)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {counts.done > 0 && !isUploading && (
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium text-text-muted hover:text-text-primary bg-surface-2 hover:bg-surface-2/80 transition-colors"
                >
                  Clear Completed
                </button>
              )}

              {counts.duplicates > 0 && !isUploading && (
                <button
                  type="button"
                  onClick={clearDuplicates}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium text-warning bg-warning/10 hover:bg-warning/20 border border-warning/30 transition-colors"
                >
                  Clear Duplicates ({counts.duplicates})
                </button>
              )}

              {counts.failed > 0 && !isUploading && (
                <button
                  type="button"
                  onClick={handleRetryFailed}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-warning bg-warning/10 hover:bg-warning/20 border border-warning/30 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Retry Failed ({counts.failed})
                </button>
              )}

              {!isUploading && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="p-1.5 text-text-muted hover:text-danger rounded-lg transition-colors"
                  title="Clear all items"
                  aria-label="Clear all items"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleStartUpload}
                disabled={isUploading || (counts.pending === 0 && counts.failed === 0)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-[10px] text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                  isUploading || (counts.pending === 0 && counts.failed === 0)
                    ? 'opacity-50 cursor-not-allowed bg-surface-2 text-text-muted border border-border'
                    : 'bg-accent hover:bg-accent-hover text-accent-ink'
                }`}
              >
                {isUploading ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-accent-ink border-t-transparent rounded-full animate-spin" />
                    Processing ({counts.uploading || counts.hashing})...
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Start Upload ({counts.pending + counts.failed})
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Overall Progress Bar */}
          <div className="py-4 border-b border-border/80">
            <ProgressBar
              progress={overallProgress}
              label="Overall Batch Progress"
              status={
                counts.failed > 0 && counts.uploading === 0
                  ? 'error'
                  : counts.done + counts.duplicates === counts.total
                  ? 'success'
                  : 'uploading'
              }
              size="md"
            />
          </div>

          {/* Queue Item List */}
          <div className="divide-y divide-border/60 max-h-[450px] overflow-y-auto mt-2 pr-1">
            {queue.map((item) => (
              <div
                key={item.id}
                className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1 min-w-0">
                    <span className="font-medium text-text-primary truncate min-w-0">
                      {item.name}
                    </span>
                    <span className="text-[11px] font-mono text-text-muted shrink-0">
                      {formatFileSize(item.size)}
                    </span>
                    {item.hash && (
                      <span
                        className="text-[10px] font-mono text-text-muted/70 truncate max-w-[120px]"
                        title={item.hash}
                      >
                        #{item.hash.substring(0, 8)}...
                      </span>
                    )}
                  </div>

                  <div className="w-full max-w-sm">
                    <ProgressBar
                      progress={item.progress}
                      status={
                        item.status === 'done'
                          ? 'success'
                          : item.status === 'duplicate'
                          ? 'idle'
                          : item.status === 'failed'
                          ? 'error'
                          : item.status === 'uploading' || item.status === 'recording'
                          ? 'uploading'
                          : 'idle'
                      }
                      size="sm"
                      showPercentage={false}
                    />
                  </div>

                  {item.error && (
                    <p
                      className={`text-[11px] mt-1 truncate ${
                        item.status === 'duplicate' ? 'text-warning' : 'text-danger'
                      }`}
                    >
                      {item.error}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                  {/* Status Badge */}
                  {item.status === 'done' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success bg-success/10 px-2.5 py-0.5 rounded-full border border-success/30 font-mono">
                      <CheckCircle2 className="w-3 h-3" />
                      Done
                    </span>
                  )}
                  {item.status === 'duplicate' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning bg-warning/10 px-2.5 py-0.5 rounded-full border border-warning/30 font-mono">
                      <Copy className="w-3 h-3" />
                      Duplicate
                    </span>
                  )}
                  {item.status === 'hashing' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent bg-accent/10 px-2.5 py-0.5 rounded-full border border-accent/30 font-mono">
                      <div className="w-2.5 h-2.5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                      Hashing...
                    </span>
                  )}
                  {item.status === 'uploading' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent bg-accent/10 px-2.5 py-0.5 rounded-full border border-accent/30 font-mono">
                      <div className="w-2.5 h-2.5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
                      {item.progress}%
                    </span>
                  )}
                  {item.status === 'recording' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 bg-amber-400/10 px-2.5 py-0.5 rounded-full border border-amber-400/30 font-mono">
                      <div className="w-2.5 h-2.5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                      Enqueuing...
                    </span>
                  )}
                  {item.status === 'requesting_url' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-warning bg-warning/10 px-2.5 py-0.5 rounded-full border border-warning/30 font-mono">
                      Signing URL...
                    </span>
                  )}
                  {item.status === 'pending' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-text-muted bg-surface-2 px-2.5 py-0.5 rounded-full border border-border font-mono">
                      <Clock className="w-3 h-3" />
                      Pending
                    </span>
                  )}
                  {item.status === 'failed' && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-danger bg-danger/10 px-2.5 py-0.5 rounded-full border border-danger/30 font-mono">
                      <AlertCircle className="w-3 h-3" />
                      Failed
                    </span>
                  )}

                  {/* Actions */}
                  {item.status === 'failed' && !isUploading && (
                    <button
                      type="button"
                      onClick={() => handleRetrySingle(item.id)}
                      className="p-1 rounded-md text-warning hover:bg-warning/10 transition-colors"
                      title="Retry upload"
                      aria-label="Retry upload"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {item.status !== 'uploading' &&
                    item.status !== 'requesting_url' &&
                    item.status !== 'hashing' &&
                    !isUploading && (
                      <button
                        type="button"
                        onClick={() => removeQueueItem(item.id)}
                        className="p-1 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                        title="Remove file"
                        aria-label="Remove file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
