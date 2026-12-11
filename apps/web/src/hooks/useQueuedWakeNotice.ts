import { useEffect, useState } from 'react'

export const WORKER_WAKE_NOTICE_DELAY_MS = 10_000

/**
 * Returns true once `isWaiting` has remained continuously true for at least
 * `delayMs` milliseconds, and resets immediately when `isWaiting` becomes false.
 */
export function useQueuedWakeNotice(
  isWaiting: boolean,
  delayMs: number = WORKER_WAKE_NOTICE_DELAY_MS
): boolean {
  const [showNotice, setShowNotice] = useState(false)

  useEffect(() => {
    if (!isWaiting) {
      setShowNotice(false)
      return
    }

    const timer = window.setTimeout(() => {
      setShowNotice(true)
    }, delayMs)

    return () => {
      window.clearTimeout(timer)
    }
  }, [isWaiting, delayMs])

  return showNotice
}
