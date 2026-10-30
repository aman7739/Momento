import { useState, useCallback, useRef } from 'react'
import { fetchMyPhotos, getPhotoDownloadUrl, reportMatchNotMe } from '../lib/gallery'
import type { MyPhotoItem } from '../types/database'

export function useMatches(initialEventId?: string) {
  const [photos, setPhotos] = useState<MyPhotoItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState<boolean>(false)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [selectedPhoto, setSelectedPhoto] = useState<MyPhotoItem | null>(null)
  const [downloadingPhotoId, setDownloadingPhotoId] = useState<string | null>(null)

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

      try {
        const { error: rpcErr } = await reportMatchNotMe(matchId)
        if (rpcErr) throw rpcErr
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
    [photos, selectedPhoto]
  )

  /**
   * Requests a 15-minute signed original URL and triggers browser download.
   */
  const downloadPhoto = useCallback(async (photoId: string): Promise<string | null> => {
    setDownloadingPhotoId(photoId)
    setError(null)

    try {
      const { data, error: dlErr } = await getPhotoDownloadUrl(photoId)
      if (dlErr) throw dlErr
      if (!data?.original_url) throw new Error('No download URL returned')

      // Trigger download via anchor element
      const a = document.createElement('a')
      a.href = data.original_url
      a.download = `photo_${photoId}.jpg`
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)

      return data.original_url
    } catch (err: any) {
      console.error('Failed to download photo:', err)
      setError(err.message || 'Failed to prepare download URL')
      return null
    } finally {
      setDownloadingPhotoId(null)
    }
  }, [])

  return {
    photos,
    totalCount,
    isLoading,
    isLoadingMore,
    error,
    hasMore,
    selectedPhoto,
    downloadingPhotoId,
    loadPhotos,
    loadMore,
    reportNotMe,
    downloadPhoto,
    setSelectedPhoto,
    setPhotos
  }
}
