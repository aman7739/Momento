import { useState, useCallback, useRef } from 'react'
import {
  fetchMyPhotos,
  getPhotoDownloadUrl,
  reportMatchNotMe,
  downloadBatchPhotos,
  submitGuestInquiry,
  triggerBrowserDownload
} from '../lib/gallery'
import { withdrawConsent } from '../lib/consent'
import type { MyPhotoItem, BatchDownloadProgress } from '../types/database'

export function useMatches(initialEventId?: string) {
  const [photos, setPhotos] = useState<MyPhotoItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState<boolean>(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [selectedPhoto, setSelectedPhoto] = useState<MyPhotoItem | null>(null)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [downloadingPhotoId, setDownloadingPhotoId] = useState<string | null>(null)
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null)

  // Multi-selection state
  const [isSelectionMode, setIsSelectionMode] = useState<boolean>(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [batchProgress, setBatchProgress] = useState<BatchDownloadProgress>({
    total: 0,
    completed: 0,
    failed: 0,
    isDownloading: false
  })

  const activeEventIdRef = useRef<string | undefined>(initialEventId)

  /**
   * Loads initial photo stream for an event.
   */
  const loadPhotos = useCallback(async (eventId: string) => {
    if (!eventId) return
    activeEventIdRef.current = eventId
    setIsLoading(true)
    setError(null)

    try {
      const { data, error: fetchErr } = await fetchMyPhotos(eventId, null, 20)

      if (fetchErr) throw fetchErr

      if (data) {
        setPhotos(data.photos)
        setTotalCount(data.total_count)
        setHasMore(data.has_more)
        setNextCursor(data.next_cursor)
      }
    } catch (err: any) {
      console.error('Failed to load photos:', err)
      setError(err.message || 'Failed to load your photos')
    } finally {
      setIsLoading(false)
    }
  }, [])

  /**
   * Loads next page of photos using the timestamp cursor.
   */
  const loadMore = useCallback(async () => {
    const eventId = activeEventIdRef.current
    if (!eventId || !hasMore || !nextCursor || isLoadingMore) return

    setIsLoadingMore(true)

    try {
      const { data, error: fetchErr } = await fetchMyPhotos(eventId, nextCursor, 20)

      if (fetchErr) throw fetchErr

      if (data) {
        setPhotos((prev) => [...prev, ...data.photos])
        setHasMore(data.has_more)
        setNextCursor(data.next_cursor)
        setTotalCount(data.total_count)
      }
    } catch (err: any) {
      console.error('Failed to load more photos:', err)
      setError(err.message || 'Failed to load additional photos')
    } finally {
      setIsLoadingMore(false)
    }
  }, [hasMore, nextCursor, isLoadingMore])

  /**
   * Optimistically removes a false positive match ("Not me"),
   * calling the server RPC to transition status to 'rejected' (FLOW.md Flow 6).
   */
  const reportNotMe = useCallback(
    async (matchId: string): Promise<boolean> => {
      // Find photo to allow rollback if RPC fails
      const previousPhotos = [...photos]
      const photoToReject = photos.find((p) => p.match_id === matchId)

      // Optimistic update
      setPhotos((prev) => prev.filter((p) => p.match_id !== matchId))
      setTotalCount((prev) => Math.max(0, prev - 1))
      if (selectedPhoto?.match_id === matchId) {
        setSelectedPhoto(null)
      }
      if (lightboxIndex !== null && photos[lightboxIndex]?.match_id === matchId) {
        setLightboxIndex(null)
      }

      try {
        const { data, error: rpcErr } = await reportMatchNotMe(matchId)
        if (rpcErr) throw rpcErr

        if (data?.calibrated_threshold !== undefined) {
          const pct = (data.calibrated_threshold * 100).toFixed(1)
          const demoted = data.demoted_count || 0
          setFeedbackNotice(
            demoted > 0
              ? `Match removed. Your accuracy threshold was calibrated to ${pct}% and ${demoted} borderline ${demoted === 1 ? 'photo was' : 'photos were'} moved to review.`
              : `Match removed. Your matching threshold was calibrated to ${pct}% to prevent similar false matches.`
          )
          if (demoted > 0 && activeEventIdRef.current) {
            void loadPhotos(activeEventIdRef.current)
          }
        }
        return true
      } catch (err: any) {
        console.error('Failed to report match:', err)
        // Rollback state on error
        setPhotos(previousPhotos)
        if (photoToReject) {
          setTotalCount((prev) => prev + 1)
        }
        setError(err.message || 'Failed to remove photo')
        return false
      }
    },
    [photos, selectedPhoto, lightboxIndex, loadPhotos]
  )

  /**
   * Requests a 15-minute signed original URL (or authenticated Drive proxy URL) and triggers browser download.
   */
  const downloadPhoto = useCallback(async (photoId: string): Promise<string | null> => {
    setDownloadingPhotoId(photoId)
    setError(null)

    try {
      const { data, error: dlErr } = await getPhotoDownloadUrl(photoId)
      if (dlErr) throw dlErr
      if (!data?.original_url) throw new Error('No download URL returned')

      await triggerBrowserDownload(
        data.original_url,
        data.filename || `momento_${photoId.slice(0, 8)}.jpg`,
        {
          requiresAuthHeader: Boolean(data.requires_auth_header),
          requireImageResponse: data.source_type === 'gdrive'
        }
      )

      return data.original_url
    } catch (err: unknown) {
      console.error('Failed to download photo:', err)
      const message = err instanceof Error ? err.message : 'Failed to prepare download URL'
      setError(message)
      return null
    } finally {
      setDownloadingPhotoId(null)
    }
  }, [])

  /**
   * Multi-selection controls
   */
  const toggleSelect = useCallback((photoId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(photoId)) {
        next.delete(photoId)
      } else {
        next.add(photoId)
      }
      return next
    })
  }, [])

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(photos.map((p) => p.photo_id)))
  }, [photos])

  const deselectAll = useCallback(() => {
    setSelectedIds(new Set())
  }, [])

  /**
   * Downloads all currently selected photos in batch.
   */
  const downloadBatchSelected = useCallback(async () => {
    const ids = Array.from(selectedIds)
    if (ids.length === 0) return

    setBatchProgress({
      total: ids.length,
      completed: 0,
      failed: 0,
      isDownloading: true
    })

    try {
      const { successful, failed } = await downloadBatchPhotos(ids, (completed, total) => {
        setBatchProgress((prev) => ({
          ...prev,
          completed,
          total
        }))
      })

      if (failed > 0) {
        setError(`Downloaded ${successful} photos; ${failed} failed to download.`)
      }

      // Clear selection after completion
      setSelectedIds(new Set())
      setIsSelectionMode(false)
    } catch (err: any) {
      console.error('Batch download failed:', err)
      setError(err.message || 'Batch download failed')
    } finally {
      setBatchProgress((prev) => ({ ...prev, isDownloading: false }))
    }
  }, [selectedIds])

  /**
   * Submits a missing photo inquiry to the photographer.
   */
  const submitInquiry = useCallback(
    async (inquiryType: string = 'missing_photo', message?: string): Promise<boolean> => {
      const eventId = activeEventIdRef.current
      if (!eventId) return false

      try {
        const { error: inqErr } = await submitGuestInquiry(eventId, inquiryType, message)
        if (inqErr) throw inqErr
        return true
      } catch (err: any) {
        console.error('Failed to submit inquiry:', err)
        setError(err.message || 'Failed to submit inquiry')
        return false
      }
    },
    []
  )

  /**
   * Withdraws biometric consent and purges all reference embeddings and matches (FLOW.md Flow 8 & C-PRIV-03).
   */
  const withdrawUserConsent = useCallback(
    async (eventId?: string): Promise<boolean> => {
      const targetEventId = eventId || activeEventIdRef.current
      if (!targetEventId) return false

      setIsLoading(true)
      setError(null)

      try {
        const { data, error: withdrawErr } = await withdrawConsent(targetEventId)
        if (withdrawErr || !data?.success) {
          throw withdrawErr || new Error('Consent withdrawal failed')
        }

        setPhotos([])
        setTotalCount(0)
        setSelectedIds(new Set())
        setIsSelectionMode(false)
        return true
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err)
        console.error('Failed to withdraw consent:', err)
        setError(errorMsg || 'Failed to withdraw consent')
        return false
      } finally {
        setIsLoading(false)
      }
    },
    []
  )

  return {
    photos,
    totalCount,
    isLoading,
    isLoadingMore,
    error,
    setError,
    hasMore,
    selectedPhoto,
    lightboxIndex,
    downloadingPhotoId,
    isSelectionMode,
    selectedIds,
    batchProgress,
    feedbackNotice,
    setFeedbackNotice,
    loadPhotos,
    loadMore,
    reportNotMe,
    downloadPhoto,
    setSelectedPhoto,
    setLightboxIndex,
    setPhotos,
    setIsSelectionMode,
    toggleSelect,
    selectAll,
    deselectAll,
    downloadBatchSelected,
    submitInquiry,
    withdrawUserConsent
  }
}

