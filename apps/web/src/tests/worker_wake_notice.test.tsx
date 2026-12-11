// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import {
  useQueuedWakeNotice,
  WORKER_WAKE_NOTICE_DELAY_MS
} from '../hooks/useQueuedWakeNotice'
import { WorkerWakeNotice } from '../components/WorkerWakeNotice'

const Probe: React.FC<{ isWaiting: boolean }> = ({ isWaiting }) => {
  const show = useQueuedWakeNotice(isWaiting)
  return show ? <WorkerWakeNotice /> : null
}

describe('On-demand worker waking notice', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays hidden until queued > 10s, then renders and clears immediately when active', () => {
    const { rerender } = render(<Probe isWaiting={true} />)

    expect(screen.queryByTestId('worker-wake-notice')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(WORKER_WAKE_NOTICE_DELAY_MS - 100)
    })
    expect(screen.queryByTestId('worker-wake-notice')).toBeNull()

    act(() => {
      vi.advanceTimersByTime(100)
    })
    const notice = screen.getByTestId('worker-wake-notice')
    expect(notice.textContent).toContain('Waking up (~1–2 min)')

    rerender(<Probe isWaiting={false} />)
    expect(screen.queryByTestId('worker-wake-notice')).toBeNull()
  })
})
