import React, { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  ZoomIn,
  ZoomOut,
  Camera,
  Loader2,
  CheckCircle2,
  Aperture
} from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import type { MyPhotoItem } from '../types/database'

export interface LightboxProps {
  photos: MyPhotoItem[]
  currentIndex: number
  isOpen: boolean
  onClose: () => void
  onNavigate: (newIndex: number) => void
  onDownload: (photoId: string) => Promise<string | null>
  onReportNotMe: (photo: MyPhotoItem) => void
  isDownloading?: boolean
}

export const Lightbox: React.FC<LightboxProps> = ({
  photos,
  currentIndex,
  isOpen,
  onClose,
  onNavigate,
  onDownload,
  onReportNotMe,
  isDownloading = false
}) => {
  const [isZoomed, setIsZoomed] = useState(false)

  const currentPhoto = photos[currentIndex]
  const hasPrevious = currentIndex > 0
  const hasNext = currentIndex < photos.length - 1

  const handlePrev = useCallback(() => {
    if (hasPrevious) {
      setIsZoomed(false)
      onNavigate(currentIndex - 1)
    }
  }, [hasPrevious, currentIndex, onNavigate])

  const handleNext = useCallback(() => {
    if (hasNext) {
      setIsZoomed(false)
      onNavigate(currentIndex + 1)
    }
  }, [hasNext, currentIndex, onNavigate])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      } else if (e.key === 'ArrowLeft') {
        handlePrev()
      } else if (e.key === 'ArrowRight') {
        handleNext()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, handlePrev, handleNext, onClose])

  if (!isOpen || !currentPhoto) return null

  const displayTime = currentPhoto.photo_created_at
    ? new Date(currentPhoto.photo_created_at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : new Date(currentPhoto.created_at).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit'
      })

  const viewer = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="High-resolution photo viewer"
      className="fixed inset-0 z-50 bg-bg/98 flex flex-col justify-between p-4 sm:p-6 fade-enter"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between gap-4 text-text-primary z-10">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs sm:text-sm text-text-secondary tabular-figures">
            {currentIndex + 1} / {photos.length}
          </span>
          <span className="text-border">|</span>
          <Badge variant={currentPhoto.status === 'accepted' ? 'success' : 'amber'}>
            {currentPhoto.status === 'accepted' ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 mr-1" strokeWidth={1.5} />
                Verified Match
              </>
            ) : (
              <>
                <Aperture className="w-3.5 h-3.5 mr-1" strokeWidth={1.5} />
                Auto Matched
              </>
            )}
          </Badge>
          <span className="hidden sm:inline-block font-mono text-xs text-text-muted tabular-figures">
            Captured {displayTime}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsZoomed((prev) => !prev)}
            className="text-text-secondary hover:text-text-primary"
            title={isZoomed ? 'Fit to screen' : 'Zoom 100%'}
            aria-label={isZoomed ? 'Fit to screen' : 'Zoom 100%'}
          >
            {isZoomed ? (
              <ZoomOut className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
            )}
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-text-secondary hover:text-text-primary"
            title="Close viewer (Esc)"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      {/* Main Image Center Stage */}
      <div className="relative flex-1 flex items-center justify-center my-4 overflow-hidden select-none">
        {hasPrevious && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo"
            className="absolute left-2 sm:left-4 z-20 p-2.5 rounded-xl bg-surface hover:bg-surface-2 text-text-primary border border-border transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <ChevronLeft className="w-5 h-5" strokeWidth={1.5} />
          </button>
        )}

        {hasNext && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo"
            className="absolute right-2 sm:right-4 z-20 p-2.5 rounded-xl bg-surface hover:bg-surface-2 text-text-primary border border-border transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <ChevronRight className="w-5 h-5" strokeWidth={1.5} />
          </button>
        )}

        <div
          className={`transition-transform duration-200 ease-out max-w-full max-h-full flex items-center justify-center ${
            isZoomed ? 'scale-125 cursor-zoom-out' : 'cursor-zoom-in'
          }`}
          onClick={() => setIsZoomed((prev) => !prev)}
        >
          {currentPhoto.thumbnail_url ? (
            <img
              src={currentPhoto.thumbnail_url}
              alt={`Enlarged view of photo ${currentIndex + 1}`}
              className="max-h-[75vh] max-w-[90vw] object-contain rounded-lg border border-border"
            />
          ) : (
            <div className="w-64 h-64 rounded-2xl bg-surface-2 flex items-center justify-center border border-border">
              <Camera className="w-12 h-12 text-text-muted/40" strokeWidth={1.5} />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs z-10 border-t border-border pt-3">
        <div className="text-text-muted font-mono text-xs text-center sm:text-left tabular-figures">
          <span>15-min signed download token</span>
          {currentPhoto.width && currentPhoto.height && (
            <span className="ml-2 text-text-muted">
              &middot; {currentPhoto.width} &times; {currentPhoto.height} px
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onReportNotMe(currentPhoto)}
            className="text-text-secondary hover:text-danger hover:border-danger/40"
          >
            <EyeOff className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
            Not Me (Remove Match)
          </Button>

          <Button
            variant="amber"
            size="sm"
            disabled={isDownloading}
            onClick={() => onDownload(currentPhoto.photo_id)}
          >
            {isDownloading ? (
              <>
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" strokeWidth={1.5} />
                Preparing Download...
              </>
            ) : (
              <>
                <Download className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                Download High-Res Original
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(viewer, document.body)
  }

  return viewer
}
