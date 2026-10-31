import React, { useMemo } from 'react'
import { Check, X, User, Sparkles, ZoomIn } from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card } from './ui/card'
import type { ReviewQueueItem } from '../types/database'

interface ReviewCardProps {
  item: ReviewQueueItem
  isLoading?: boolean
  onAccept: (matchId: string) => void
  onReject: (matchId: string) => void
  onInspectPhoto?: (photoUrl: string) => void
}

export const ReviewCard: React.FC<ReviewCardProps> = ({
  item,
  isLoading = false,
  onAccept,
  onReject,
  onInspectPhoto
}) => {
  // Compute bounding box percentage styling if photo dimensions and bbox exist
  const bboxStyle = useMemo(() => {
    if (!item.face_bbox || !item.photo_width || !item.photo_height) {
      return null
    }

    const { x, y, w, h } = item.face_bbox
    const left = (x / item.photo_width) * 100
    const top = (y / item.photo_height) * 100
    const width = (w / item.photo_width) * 100
    const height = (h / item.photo_height) * 100

    return {
      left: `${Math.max(0, Math.min(100, left))}%`,
      top: `${Math.max(0, Math.min(100, top))}%`,
      width: `${Math.max(1, Math.min(100, width))}%`,
      height: `${Math.max(1, Math.min(100, height))}%`
    }
  }, [item.face_bbox, item.photo_width, item.photo_height])

  // Compute face crop styling for the avatar zoom circle
  const faceCropStyle = useMemo(() => {
    if (!item.face_bbox || !item.photo_width || !item.photo_height || !item.thumbnail_url) {
      return null
    }

    const { x, y, w, h } = item.face_bbox
    // Zoom factor based on face ratio
    const scaleX = (item.photo_width / w) * 100
    const scaleY = (item.photo_height / h) * 100
    // Center point
    const centerX = ((x + w / 2) / item.photo_width) * 100
    const centerY = ((y + h / 2) / item.photo_height) * 100

    return {
      backgroundImage: `url(${item.thumbnail_url})`,
      backgroundPosition: `${centerX}% ${centerY}%`,
      backgroundSize: `${scaleX}% ${scaleY}%`,
      backgroundRepeat: 'no-repeat'
    }
  }, [item.face_bbox, item.photo_width, item.photo_height, item.thumbnail_url])

  const similarityPercent = (item.similarity * 100).toFixed(1)

  return (
    <Card className="bg-surface border-border overflow-hidden flex flex-col transition-all duration-200 hover:border-border/80 hover:shadow-lg">
      {/* Photo Preview Container with Bounding Box Overlay */}
      <div className="relative aspect-[4/3] bg-surface-2 overflow-hidden group">
        <img
          src={item.thumbnail_url || item.thumbnail_path}
          alt={`Review candidate photo ${item.photo_id.substring(0, 8)}`}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          loading="lazy"
        />

        {/* Bounding Box on Photo */}
        {bboxStyle && (
          <div
            style={bboxStyle}
            data-testid="face-bounding-box"
            className="absolute border-2 border-amber-400 bg-amber-400/20 rounded shadow-[0_0_12px_rgba(245,158,11,0.6)] pointer-events-none transition-all duration-300"
          >
            <span className="absolute -top-5 left-0 px-1 py-0.5 bg-surface/95 text-amber-400 text-[10px] font-mono font-bold rounded shadow border border-amber-400/40 whitespace-nowrap">
              {similarityPercent}% match
            </span>
          </div>
        )}

        {/* Zoom inspect button overlay */}
        {onInspectPhoto && item.thumbnail_url && (
          <button
            type="button"
            onClick={() => onInspectPhoto(item.thumbnail_url!)}
            className="absolute top-3 right-3 p-2 bg-surface/90 text-text-primary hover:text-white hover:bg-surface rounded-full shadow border border-border/80 opacity-0 group-hover:opacity-100 transition-opacity focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-accent"
            aria-label="Inspect full photo preview"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        )}

        {/* Floating Confidence Pill */}
        <div className="absolute bottom-3 left-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface/90 backdrop-blur-sm border border-border/80 text-xs font-mono font-semibold text-warning">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>{similarityPercent}%</span>
        </div>
      </div>

      {/* Card Content & Candidate Information */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-4">
        <div className="flex items-center gap-3">
          {/* Cropped Face Zoom Circle or Guest Avatar */}
          <div className="relative flex-shrink-0">
            {faceCropStyle ? (
              <div
                style={faceCropStyle}
                data-testid="cropped-face-preview"
                className="w-12 h-12 rounded-full border-2 border-amber-400 shadow-sm bg-surface-2"
                aria-label={`Cropped detected face for ${item.guest_name}`}
                role="img"
              />
            ) : item.guest_avatar_url ? (
              <img
                src={item.guest_avatar_url}
                alt={item.guest_name}
                className="w-12 h-12 rounded-full object-cover border border-border"
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-surface-2 border border-border flex items-center justify-center text-text-muted">
                <User className="w-6 h-6" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-text-primary truncate">
                {item.guest_name}
              </h4>
              <Badge variant="warning" className="text-[10px] px-1.5 py-0 font-mono">
                Review Tier
              </Badge>
            </div>
            <p className="text-xs text-text-muted font-mono truncate mt-0.5">
              ID: {item.match_id.substring(0, 8)}…
            </p>
          </div>
        </div>

        {/* Moderation Controls */}
        <div className="pt-2 border-t border-border/60 flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onReject(item.match_id)}
            disabled={isLoading}
            className="flex-1 border-danger/40 text-danger hover:bg-danger/10 hover:border-danger hover:text-danger focus-visible:ring-danger min-h-[40px]"
            aria-label={`Reject match for ${item.guest_name}`}
          >
            <X className="w-4 h-4 mr-1.5 text-danger" />
            <span>Reject</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => onAccept(item.match_id)}
            disabled={isLoading}
            className="flex-1 bg-success hover:bg-success/90 text-white font-medium focus-visible:ring-success min-h-[40px]"
            aria-label={`Accept match for ${item.guest_name}`}
          >
            <Check className="w-4 h-4 mr-1.5" />
            <span>Accept</span>
          </Button>
        </div>
      </div>
    </Card>
  )
}
