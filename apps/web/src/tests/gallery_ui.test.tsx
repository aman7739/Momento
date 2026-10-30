// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { Camera, Calendar } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PhotoGrid } from '../components/PhotoGrid'
import { Lightbox } from '../components/Lightbox'
import type { MyPhotoItem } from '../types/database'

const MOCK_PHOTOS: MyPhotoItem[] = [
  {
    match_id: 'match-1',
    photo_id: 'photo-1',
    storage_path: 'originals/e1/p1.jpg',
    thumbnail_path: 'thumbs/e1/p1.webp',
    thumbnail_url: 'https://test.storage/thumbs/p1.webp',
    status: 'auto',
    created_at: '2026-10-30T20:00:00Z',
    photo_created_at: '2026-10-30T19:45:00Z',
    width: 1920,
    height: 1080
  },
  {
    match_id: 'match-2',
    photo_id: 'photo-2',
    storage_path: 'originals/e1/p2.jpg',
    thumbnail_path: 'thumbs/e1/p2.webp',
    thumbnail_url: 'https://test.storage/thumbs/p2.webp',
    status: 'accepted',
    created_at: '2026-10-30T20:05:00Z',
    photo_created_at: '2026-10-30T19:55:00Z',
    width: 1080,
    height: 1080
  }
]

describe('Day 26: Gallery UI Components & Interactions Suite', () => {
  afterEach(() => {
    cleanup()
  })

  describe('EmptyState Component', () => {
    it('renders title, description, and primary action correctly', () => {
      render(
        <EmptyState
          icon={Camera}
          title="No Photos Found"
          description="Your match list is currently empty."
          action={<button>Join Event</button>}
        />
      )

      expect(screen.getByText('No Photos Found')).toBeDefined()
      expect(screen.getByText('Your match list is currently empty.')).toBeDefined()
      expect(screen.getByRole('button', { name: 'Join Event' })).toBeDefined()
    })

    it('renders secondary action when provided', () => {
      render(
        <EmptyState
          icon={Calendar}
          title="No Events"
          description="You have not joined any events."
          action={<button>Primary</button>}
          secondaryAction={<button>Secondary</button>}
        />
      )

      expect(screen.getByRole('button', { name: 'Primary' })).toBeDefined()
      expect(screen.getByRole('button', { name: 'Secondary' })).toBeDefined()
    })
  })

  describe('PhotoGrid Component', () => {
    it('renders all photos with status badges and timestamps', () => {
      const onPhotoClick = vi.fn()
      const onDownload = vi.fn()
      const onReportNotMe = vi.fn()

      render(
        <PhotoGrid
          photos={MOCK_PHOTOS}
          onPhotoClick={onPhotoClick}
          onDownload={onDownload}
          onReportNotMe={onReportNotMe}
        />
      )

      expect(screen.getByText('Matched')).toBeDefined()
      expect(screen.getByText('Verified')).toBeDefined()
      expect(screen.getAllByRole('img')).toHaveLength(2)
    })

    it('triggers onPhotoClick when user clicks a photo thumbnail', () => {
      const onPhotoClick = vi.fn()
      const onDownload = vi.fn()
      const onReportNotMe = vi.fn()

      render(
        <PhotoGrid
          photos={MOCK_PHOTOS}
          onPhotoClick={onPhotoClick}
          onDownload={onDownload}
          onReportNotMe={onReportNotMe}
        />
      )

      const images = screen.getAllByRole('img')
      const firstImage = images[0]
      expect(firstImage).toBeDefined()
      fireEvent.click(firstImage!.parentElement!)

      expect(onPhotoClick).toHaveBeenCalledWith(MOCK_PHOTOS[0], 0)
    })

    it('supports multi-selection toggle when isSelectionMode is active', () => {
      const onToggleSelect = vi.fn()
      const selectedIds = new Set(['photo-1'])

      render(
        <PhotoGrid
          photos={MOCK_PHOTOS}
          onPhotoClick={vi.fn()}
          onDownload={vi.fn()}
          onReportNotMe={vi.fn()}
          isSelectionMode={true}
          selectedIds={selectedIds}
          onToggleSelect={onToggleSelect}
        />
      )

      const checkboxes = screen.getAllByRole('checkbox')
      expect(checkboxes).toHaveLength(2)

      // First checkbox is checked
      expect(checkboxes[0]?.getAttribute('aria-checked')).toBe('true')
      // Second checkbox is not checked
      expect(checkboxes[1]?.getAttribute('aria-checked')).toBe('false')

      // Clicking thumbnail toggles selection
      const images = screen.getAllByRole('img')
      const secondImage = images[1]
      expect(secondImage).toBeDefined()
      fireEvent.click(secondImage!.parentElement!)
      expect(onToggleSelect).toHaveBeenCalledWith('photo-2')
    })

    it('triggers onDownload when download button is clicked', () => {
      const onDownload = vi.fn().mockResolvedValue('url')

      render(
        <PhotoGrid
          photos={MOCK_PHOTOS}
          onPhotoClick={vi.fn()}
          onDownload={onDownload}
          onReportNotMe={vi.fn()}
        />
      )

      const downloadBtns = screen.getAllByTitle('Download high-resolution photo')
      const firstDownloadBtn = downloadBtns[0]
      expect(firstDownloadBtn).toBeDefined()
      fireEvent.click(firstDownloadBtn!)
      expect(onDownload).toHaveBeenCalledWith('photo-1')
    })

    it('triggers onReportNotMe when not me button is clicked', () => {
      const onReportNotMe = vi.fn()

      render(
        <PhotoGrid
          photos={MOCK_PHOTOS}
          onPhotoClick={vi.fn()}
          onDownload={vi.fn()}
          onReportNotMe={onReportNotMe}
        />
      )

      const notMeBtns = screen.getAllByTitle('Not me (remove false positive)')
      const firstNotMeBtn = notMeBtns[0]
      expect(firstNotMeBtn).toBeDefined()
      fireEvent.click(firstNotMeBtn!)
      expect(onReportNotMe).toHaveBeenCalledWith(MOCK_PHOTOS[0])
    })
  })

  describe('Lightbox Full-Screen Viewer', () => {
    it('renders current photo and responds to keyboard navigation and escape', () => {
      const onNavigate = vi.fn()
      const onClose = vi.fn()
      const onDownload = vi.fn().mockResolvedValue('url')
      const onReportNotMe = vi.fn()

      render(
        <Lightbox
          photos={MOCK_PHOTOS}
          currentIndex={0}
          isOpen={true}
          onClose={onClose}
          onNavigate={onNavigate}
          onDownload={onDownload}
          onReportNotMe={onReportNotMe}
        />
      )

      expect(screen.getByText('1 / 2')).toBeDefined()
      expect(screen.getByText('Auto Matched')).toBeDefined()

      // ArrowRight advances to next photo
      fireEvent.keyDown(window, { key: 'ArrowRight' })
      expect(onNavigate).toHaveBeenCalledWith(1)

      // Escape closes the viewer
      fireEvent.keyDown(window, { key: 'Escape' })
      expect(onClose).toHaveBeenCalled()
    })

    it('toggles zoom state on zoom button click', () => {
      render(
        <Lightbox
          photos={MOCK_PHOTOS}
          currentIndex={0}
          isOpen={true}
          onClose={vi.fn()}
          onNavigate={vi.fn()}
          onDownload={vi.fn().mockResolvedValue('url')}
          onReportNotMe={vi.fn()}
        />
      )

      const zoomBtn = screen.getByTitle('Zoom 100%')
      fireEvent.click(zoomBtn)
      expect(screen.getByTitle('Fit to screen')).toBeDefined()
    })
  })
})
