import React from 'react'
import {
  Camera,
  Download,
  EyeOff,
  Sparkles,
  CheckCircle2,
  Check,
  Loader2
} from 'lucide-react'
import { Card } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import type { MyPhotoItem } from '../types/database'

export interface PhotoGridProps {
  photos: MyPhotoItem[]
  onPhotoClick: (photo: MyPhotoItem, index: number) => void
  onDownload: (photoId: string) => Promise<string | null>
  onReportNotMe: (photo: MyPhotoItem) => void
  downloadingPhotoId?: string | null
  isSelectionMode?: boolean
  selectedIds?: Set<string>
  onToggleSelect?: (photoId: string) => void
}

export const PhotoGrid: React.FC<PhotoGridProps> = ({
  photos,
  onPhotoClick,
  onDownload,
  onReportNotMe,
  downloadingPhotoId = null,
  isSelectionMode = false,
  selectedIds = new Set(),
  onToggleSelect
}) => {
  return (
    <div
      role="region"
      aria-label="Matched photos collection"
      className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6"
    >
      {photos.map((item, index) => {
        const isDownloading = downloadingPhotoId === item.photo_id
        const isSelected = selectedIds.has(item.photo_id)

        const displayDate = item.photo_created_at
          ? new Date(item.photo_created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })
          : new Date(item.created_at).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit'
            })

        return (
          <Card
            key={item.match_id}
            className={`bg-surface border-border overflow-hidden group hover:border-accent/50 transition-all flex flex-col justify-between shadow-sm relative ${
              isSelected ? 'ring-2 ring-accent border-accent' : ''
            }`}
          >
            {/* Clickable Image Thumbnail Canvas */}
            <div
              onClick={() => {
                if (isSelectionMode && onToggleSelect) {
                  onToggleSelect(item.photo_id)
                } else {
                  onPhotoClick(item, index)
                }
              }}
              className="w-full aspect-[4/3] bg-surface-2 flex items-center justify-center relative cursor-pointer overflow-hidden select-none"
            >
              {item.thumbnail_url ? (
                <img
                  src={item.thumbnail_url}
                  alt={`Matched event photo ${index + 1}`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
              ) : (
                <Camera className="w-10 h-10 text-text-muted/40" />
              )}

              {/* Lens Focal Framing Overlay */}
              <div className="absolute inset-3 border border-dashed border-white/20 rounded-lg pointer-events-none group-hover:border-accent/40 transition-colors" />

              {/* Selection Checkbox Pill (Visible in Selection Mode or Hover) */}
              {isSelectionMode && (
                <div
                  className={`absolute top-3 left-3 w-6 h-6 rounded-md flex items-center justify-center transition-all z-10 ${
                    isSelected
                      ? 'bg-accent text-white shadow-md'
                      : 'bg-black/60 border border-white/30 text-transparent hover:border-white'
                  }`}
                  role="checkbox"
                  aria-checked={isSelected}
                  aria-label={`Select photo ${index + 1}`}
                >
                  <Check className={`w-3.5 h-3.5 ${isSelected ? 'opacity-100' : 'opacity-0'}`} />
                </div>
              )}

              {/* Status Badge */}
              <div className="absolute top-3 right-3">
                <Badge
                  variant={item.status === 'accepted' ? 'success' : 'amber'}
                  className="text-[10px] font-mono shadow-md backdrop-blur-md"
                >
                  {item.status === 'accepted' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 mr-1" />
                      Verified
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3 h-3 mr-1" />
                      Matched
                    </>
                  )}
                </Badge>
              </div>

              {/* Timestamp & Index Overlay */}
              <span className="absolute bottom-2 left-3 text-[10px] font-mono text-white/80 bg-black/50 px-2 py-0.5 rounded backdrop-blur-sm">
                #{index + 1} &bull; {displayDate}
              </span>
            </div>

            {/* Bottom Details & Quick Actions Bar */}
            <div className="p-3.5 flex items-center justify-between gap-2 border-t border-border/70">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-text-primary truncate">
                  Event Photo #{index + 1}
                </p>
                <p className="text-[10px] font-mono text-text-muted">
                  15-min signed token
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-text-muted hover:text-danger hover:bg-danger/10"
                  title="Not me (remove false positive)"
                  aria-label={`Not me for photo ${index + 1}`}
                  onClick={() => onReportNotMe(item)}
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </Button>

                <Button
                  variant="amber"
                  size="icon"
                  className="h-8 w-8 min-h-[32px] min-w-[32px]"
                  title="Download high-resolution photo"
                  aria-label={`Download photo ${index + 1}`}
                  disabled={isDownloading}
                  onClick={() => onDownload(item.photo_id)}
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )
      })}
    </div>
  )
}
