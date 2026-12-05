import React from 'react'
import {
  Camera,
  Download,
  EyeOff,
  Aperture,
  CheckCircle2,
  Check,
  Loader2
} from 'lucide-react'
import { Card } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { ViewfinderCorners } from './ViewfinderMark'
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
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
    >
      {photos.map((item, index) => {
        const isDownloading = downloadingPhotoId === item.photo_id
        const isSelected = selectedIds.has(item.photo_id)
        const frameNum = String(index + 1).padStart(2, '0')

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
            className={`bg-surface border-border overflow-hidden group hover:border-text-muted/40 transition-colors duration-150 ease-out flex flex-col justify-between relative ${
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
              className="w-full aspect-[4/3] bg-deep flex items-center justify-center relative cursor-pointer overflow-hidden select-none"
            >
              {item.thumbnail_url ? (
                <img
                  src={item.thumbnail_url}
                  alt={`Matched event photo ${index + 1}`}
                  className="w-full h-full object-cover transition-opacity duration-200 ease-out group-hover:opacity-90"
                  loading="lazy"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
              ) : (
                <Camera className="w-8 h-8 text-text-muted/40" strokeWidth={1.5} />
              )}

              {/* Precision Optical Viewfinder Brackets */}
              <ViewfinderCorners size="sm" active={isSelected} />

              {/* Selection Checkbox */}
              {isSelectionMode && (
                <div
                  className={`absolute top-3 left-3 w-6 h-6 rounded-md flex items-center justify-center transition-[background-color,border-color] duration-150 z-20 ${
                    isSelected
                      ? 'bg-accent text-accent-ink'
                      : 'bg-[#12110F]/80 border border-white/30 text-transparent hover:border-white'
                  }`}
                  role="checkbox"
                  aria-checked={isSelected}
                  aria-label={`Select photo ${index + 1}`}
                >
                  <Check className={`w-3.5 h-3.5 ${isSelected ? 'opacity-100' : 'opacity-0'}`} strokeWidth={2} />
                </div>
              )}

              {/* Status Badge */}
              <div className="absolute top-3 right-3 z-20">
                <Badge
                  variant={item.status === 'accepted' ? 'success' : 'amber'}
                  className="bg-surface/95 text-[11px]"
                >
                  {item.status === 'accepted' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 mr-1" strokeWidth={1.5} />
                      Verified
                    </>
                  ) : (
                    <>
                      <Aperture className="w-3 h-3 mr-1" strokeWidth={1.5} />
                      Matched
                    </>
                  )}
                </Badge>
              </div>

              {/* Film Frame Index Overlay */}
              <span className="absolute bottom-3 left-3 text-[11px] font-mono text-[#EFE9DE] bg-[#12110F]/85 border border-white/15 px-2 py-0.5 rounded-md tabular-figures z-20">
                {frameNum} &middot; {displayDate}
              </span>
            </div>

            {/* Bottom Details & Quick Actions Bar */}
            <div className="p-3.5 flex items-center justify-between gap-2 border-t border-border bg-surface">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-text-primary truncate tabular-figures">
                  Frame #{index + 1}
                </p>
                <p className="text-xs font-mono text-text-muted">
                  15m signed URL
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 min-h-[32px] min-w-[32px] text-text-muted hover:text-danger hover:bg-danger/10"
                  title="Not me (remove false positive)"
                  aria-label={`Not me for photo ${index + 1}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onReportNotMe(item)
                  }}
                >
                  <EyeOff className="w-4 h-4" strokeWidth={1.5} />
                </Button>

                <Button
                  type="button"
                  variant="amber"
                  size="icon"
                  className="h-8 w-8 min-h-[32px] min-w-[32px]"
                  title="Download high-resolution photo"
                  aria-label={`Download photo ${index + 1}`}
                  disabled={isDownloading}
                  onClick={(e) => {
                    e.stopPropagation()
                    onDownload(item.photo_id)
                  }}
                >
                  {isDownloading ? (
                    <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.5} />
                  ) : (
                    <Download className="w-4 h-4" strokeWidth={1.5} />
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
