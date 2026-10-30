import React, { useEffect, useState, useCallback } from 'react'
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
  Sparkles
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

  // Keyboard navigation listener (Left, Right, Escape)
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="High-resolution photo viewer"
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6 animate-in fade-in duration-200"
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between gap-4 text-text-primary z-10">
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs sm:text-sm text-text-muted">
            {currentIndex + 1} / {photos.length}
          </span>
          <span className="text-border">&bull;</span>
          <Badge
            variant={currentPhoto.status === 'accepted' ? 'success' : 'amber'}
            className="text-[10px] font-mono shadow-sm"
          >
            {currentPhoto.status === 'accepted' ? (
              <>
                <CheckCircle2 className="w-3 h-3 mr-1" />
                Verified Match
              </>
            ) : (
              <>
                <Sparkles className="w-3 h-3 mr-1" />
                Auto Matched
              </>
            )}
          </Badge>
          <span className="hidden sm:inline-block font-mono text-xs text-text-muted">
            Captured {displayTime}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Zoom toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsZoomed((prev) => !prev)}
            className="text-text-muted hover:text-text-primary"
            title={isZoomed ? 'Fit to screen' : 'Zoom 100%'}
            aria-label={isZoomed ? 'Fit to screen' : 'Zoom 100%'}
          >
            {isZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
          </Button>

          {/* Close Lightbox */}
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary"
            title="Close viewer (Esc)"
            aria-label="Close viewer"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Main Image Center Stage */}
      <div className="relative flex-1 flex items-center justify-center my-4 overflow-hidden select-none">
        {/* Previous Button */}
        {hasPrevious && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous photo"
            className="absolute left-2 sm:left-4 z-20 p-2.5 rounded-full bg-surface/80 hover:bg-surface text-text-primary border border-border/80 shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Next Button */}
        {hasNext && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next photo"
            className="absolute right-2 sm:right-4 z-20 p-2.5 rounded-full bg-surface/80 hover:bg-surface text-text-primary border border-border/80 shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-accent"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}

        {/* Display Image */}
        <div
          className={`transition-all duration-300 max-w-full max-h-full flex items-center justify-center ${
            isZoomed ? 'scale-125 cursor-zoom-out' : 'cursor-zoom-in'
          }`}
          onClick={() => setIsZoomed((prev) => !prev)}
        >
          {currentPhoto.thumbnail_url ? (
            <img
              src={currentPhoto.thumbnail_url}
              alt={`Enlarged view of photo ${currentIndex + 1}`}
              className="max-h-[75vh] max-w-[90vw] object-contain rounded-lg shadow-2xl border border-border/40"
            />
          ) : (
            <div className="w-64 h-64 rounded-2xl bg-surface-2 flex items-center justify-center border border-border">
              <Camera className="w-16 h-16 text-text-muted/40" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Action Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs z-10 border-t border-border/60 pt-3">
        <div className="text-text-muted font-mono text-[11px] text-center sm:text-left">
          <span>15-min signed download token</span>
          {currentPhoto.width && currentPhoto.height && (
            <span className="ml-2 text-text-muted/70">
              &bull; {currentPhoto.width} &times; {currentPhoto.height} px
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onReportNotMe(currentPhoto)}
            className="text-xs text-text-muted hover:text-danger hover:border-danger/30"
          >
            <EyeOff className="w-3.5 h-3.5 mr-1.5" />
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
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Preparing Download...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download High-Res Original
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
