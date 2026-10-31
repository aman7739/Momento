// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ReviewCard } from '../components/ReviewCard'
import type { ReviewQueueItem } from '../types/database'

const MOCK_REVIEW_ITEM: ReviewQueueItem = {
  match_id: 'match-101',
  photo_id: 'photo-101',
  face_id: 'face-101',
  enrollment_id: 'enr-101',
  guest_user_id: 'usr-101',
  guest_name: 'John Doe',
  guest_avatar_url: null,
  similarity: 0.445,
  status: 'review',
  created_at: '2026-10-31T10:00:00Z',
  storage_path: 'originals/evt-1/photo-101.jpg',
  thumbnail_path: 'thumbs/evt-1/photo-101.webp',
  thumbnail_url: 'https://test.storage/thumbs/photo-101.webp',
  photo_width: 1920,
  photo_height: 1080,
  face_bbox: { x: 192, y: 108, w: 384, h: 432 },
  face_quality: 0.85
}

describe('Day 29: ReviewCard UI Component Suite', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders photo preview, guest name, and formatted confidence percentage', () => {
    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    )

    expect(screen.getByText('John Doe')).toBeDefined()
    expect(screen.getByText('44.5%')).toBeDefined()
    expect(screen.getByText('Review Tier')).toBeDefined()
  })

  it('calculates and renders bounding box overlay with accurate percentage geometry', () => {
    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    )

    const bbox = screen.getByTestId('face-bounding-box')
    expect(bbox).toBeDefined()
    // 192 / 1920 = 10%
    expect(bbox.style.left).toBe('10%')
    // 108 / 1080 = 10%
    expect(bbox.style.top).toBe('10%')
    // 384 / 1920 = 20%
    expect(bbox.style.width).toBe('20%')
    // 432 / 1080 = 40%
    expect(bbox.style.height).toBe('40%')
  })

  it('renders cropped face zoom avatar element', () => {
    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    )

    const crop = screen.getByTestId('cropped-face-preview')
    expect(crop).toBeDefined()
    expect(crop.style.backgroundImage).toContain('photo-101.webp')
  })

  it('invokes onAccept callback when Accept button is clicked', () => {
    const handleAccept = vi.fn()
    const handleReject = vi.fn()

    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={handleAccept}
        onReject={handleReject}
      />
    )

    const acceptBtn = screen.getByRole('button', { name: /accept match for john doe/i })
    fireEvent.click(acceptBtn)

    expect(handleAccept).toHaveBeenCalledWith('match-101')
    expect(handleReject).not.toHaveBeenCalled()
  })

  it('invokes onReject callback when Reject button is clicked', () => {
    const handleAccept = vi.fn()
    const handleReject = vi.fn()

    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={handleAccept}
        onReject={handleReject}
      />
    )

    const rejectBtn = screen.getByRole('button', { name: /reject match for john doe/i })
    fireEvent.click(rejectBtn)

    expect(handleReject).toHaveBeenCalledWith('match-101')
    expect(handleAccept).not.toHaveBeenCalled()
  })

  it('disables action buttons while moderation action is loading', () => {
    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        isLoading={true}
        onAccept={vi.fn()}
        onReject={vi.fn()}
      />
    )

    const acceptBtn = screen.getByRole('button', { name: /accept match for john doe/i })
    const rejectBtn = screen.getByRole('button', { name: /reject match for john doe/i })

    expect(acceptBtn.hasAttribute('disabled')).toBe(true)
    expect(rejectBtn.hasAttribute('disabled')).toBe(true)
  })

  it('triggers inspect photo callback when zoom button is clicked', () => {
    const handleInspect = vi.fn()

    render(
      <ReviewCard
        item={MOCK_REVIEW_ITEM}
        onAccept={vi.fn()}
        onReject={vi.fn()}
        onInspectPhoto={handleInspect}
      />
    )

    const inspectBtn = screen.getByRole('button', { name: /inspect full photo preview/i })
    fireEvent.click(inspectBtn)

    expect(handleInspect).toHaveBeenCalledWith('https://test.storage/thumbs/photo-101.webp')
  })
})
