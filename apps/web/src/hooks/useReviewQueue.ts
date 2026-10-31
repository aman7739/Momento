import { useState, useCallback } from 'react'
import { fetchReviewQueue, moderateMatch, fetchReviewQueueCount } from '../lib/moderation'
import type { ReviewQueueItem } from '../types/database'

export function useReviewQueue() {
  const [items, setItems] = useState<ReviewQueueItem[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(false)
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const fetchQueue = useCallback(async (eventId: string, limit: number = 50, offset: number = 0) => {
    setLoading(true)
    setError(null)

    const { data, error: fetchErr } = await fetchReviewQueue(eventId, limit, offset)

    if (fetchErr) {
      setError(fetchErr.message || 'Failed to load review queue')
      setItems([])
      setTotalCount(0)
    } else if (data) {
      setItems(data.items)
      setTotalCount(data.total_count)
    }

    setLoading(false)
  }, [])

  const moderate = useCallback(
    async (
      matchId: string,
      action: 'accept' | 'reject',
      notes?: string
    ): Promise<{ success: boolean; error?: string }> => {
      setActionLoading(matchId)
      setError(null)

      // Optimistic snapshot
      const previousItems = items
      const previousCount = totalCount

      // Optimistically remove moderated item
      setItems((prev) => prev.filter((item) => item.match_id !== matchId))
      setTotalCount((prev) => Math.max(0, prev - 1))

      const { data, error: modErr } = await moderateMatch(matchId, action, notes)

      setActionLoading(null)

      if (modErr || !data?.success) {
        // Rollback optimistic update
        setItems(previousItems)
        setTotalCount(previousCount)
        const errMsg = modErr?.message || data?.error || 'Moderation action failed'
        setError(errMsg)
        return { success: false, error: errMsg }
      }

      return { success: true }
    },
    [items, totalCount]
  )

  const getQueueCount = useCallback(async (eventId: string): Promise<number> => {
    const { count, error: countErr } = await fetchReviewQueueCount(eventId)
    if (!countErr) {
      setTotalCount(count)
      return count
    }
    return 0
  }, [])

  return {
    items,
    totalCount,
    loading,
    actionLoading,
    error,
    fetchQueue,
    moderate,
    getQueueCount
  }
}
