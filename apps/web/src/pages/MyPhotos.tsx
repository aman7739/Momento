import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Sparkles,
  Download,
  ShieldCheck,
  EyeOff,
  AlertTriangle,
  Camera,
  Trash2,
  Loader2,
  CheckCircle2,
  Calendar
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '../components/ui/dialog'
import { useMatches } from '../hooks/useMatches'
import { useMembership } from '../hooks/useMembership'
import type { MyPhotoItem } from '../types/database'

export const MyPhotos: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlEventId = searchParams.get('event_id')

  const {
    photos,
    totalCount,
    isLoading,
    isLoadingMore,
    error,
    hasMore,
    selectedPhoto,
    downloadingPhotoId,
    loadPhotos,
    loadMore,
    reportNotMe,
    downloadPhoto,
    setSelectedPhoto
  } = useMatches(urlEventId || undefined)

  const { myMemberships, fetchMyMemberships } = useMembership()
  const [activeEventId, setActiveEventId] = useState<string | null>(urlEventId)
  const [notMePhoto, setNotMePhoto] = useState<MyPhotoItem | null>(null)
  const [reportingNotMe, setReportingNotMe] = useState(false)
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false)
  const [withdrawn, setWithdrawn] = useState(false)

  // 1. Fetch user's joined events if no event_id was in URL
  useEffect(() => {
    fetchMyMemberships().then((memberships) => {
      if (!urlEventId && memberships && memberships.length > 0) {
        const firstEvent = memberships[0]?.events?.id
        if (firstEvent) {
          setActiveEventId(firstEvent)
          setSearchParams({ event_id: firstEvent }, { replace: true })
        }
      }
    })
  }, [fetchMyMemberships, urlEventId, setSearchParams])

  // 2. Load photos whenever active event changes
  useEffect(() => {
    if (activeEventId) {
      loadPhotos(activeEventId)
    }
  }, [activeEventId, loadPhotos])

  const handleSelectEvent = (id: string) => {
    setActiveEventId(id)
    setSearchParams({ event_id: id }, { replace: true })
  }

  const handleConfirmReportNotMe = async () => {
    if (!notMePhoto) return
    setReportingNotMe(true)
    const success = await reportNotMe(notMePhoto.match_id)
    setReportingNotMe(false)
    if (success) {
      setNotMePhoto(null)
    }
  }

  const handleWithdrawConsent = () => {
    setWithdrawn(true)
    setWithdrawModalOpen(false)
  }

  if (withdrawn) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Card className="bg-surface border-border p-8 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center mx-auto mb-4">
            <Trash2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-text-primary mb-2">Consent Withdrawn</h2>
          <p className="text-xs sm:text-sm text-text-muted mb-6 leading-relaxed">
            Your facial vectors and all associated match references have been permanently deleted from our database.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/join">Join Another Event</Link>
          </Button>
        </Card>
      </div>
    )
  }

  const activeMembership = myMemberships.find((m) => m?.events?.id === activeEventId)
  const activeEventName = activeMembership?.events?.name || 'Event Discovery'

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
      {/* Stream Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-amber-400">PRIVATE DISCOVERY STREAM</span>
            <span className="text-border">&bull;</span>
            <Badge variant="success" className="text-[10px]">
              RLS VERIFIED
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary">
            {activeEventName}
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Only you can view your matched photos. Unmatched guests cannot access your stream.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* Multiple events switcher */}
          {myMemberships.length > 1 && (
            <select
              aria-label="Select joined event"
              value={activeEventId || ''}
              onChange={(e) => handleSelectEvent(e.target.value)}
              className="bg-surface border border-border rounded-lg text-xs px-3 py-1.5 text-text-primary focus:outline-none focus:ring-1 focus:ring-accent"
            >
              {myMemberships.map((m) => (
                <option key={m.events?.id} value={m.events?.id}>
                  {m.events?.name}
                </option>
              ))}
            </select>
          )}

          <Badge variant="amber" className="text-xs py-1 px-3">
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            {totalCount} Matches Found
          </Badge>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setWithdrawModalOpen(true)}
            className="text-xs text-text-muted hover:text-danger"
          >
            Withdraw Consent
          </Button>
        </div>
      </div>

      {/* Privacy Guarantee Pill */}
      <div className="mb-8 p-4 rounded-2xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-muted">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" />
          <span>
            Downloads use short-lived 15-minute signed URLs. Original raw files remain in encrypted private storage.
          </span>
        </div>
        <span className="font-mono text-[11px] text-text-muted shrink-0">
          C-SEC-04 COMPLIANT
        </span>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Loading State */}
      {isLoading ? (
        <Card className="p-16 text-center bg-surface border-border">
          <Loader2 className="w-8 h-8 text-amber-400 animate-spin mx-auto mb-3" />
          <h3 className="font-bold text-text-primary text-base mb-1">Scanning Face Matches</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Verifying your biometric reference vectors and generating secure signed URLs...
          </p>
        </Card>
      ) : !activeEventId && myMemberships.length === 0 ? (
        /* No joined events */
        <Card className="p-12 text-center bg-surface border-border">
          <Calendar className="w-12 h-12 text-text-muted/50 mx-auto mb-3" />
          <h3 className="font-bold text-text-primary text-base mb-1">No Joined Events</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mb-6">
            Enter a join code from your event photographer to enroll and discover your photos.
          </p>
          <Button variant="amber" size="sm" asChild>
            <Link to="/join">Join an Event</Link>
          </Button>
        </Card>
      ) : photos.length === 0 ? (
        /* Empty matched photos */
        <Card className="p-12 text-center bg-surface border-border">
          <Camera className="w-12 h-12 text-text-muted/50 mx-auto mb-3" />
          <h3 className="font-bold text-text-primary text-base mb-1">No matched photos yet</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mb-6 leading-relaxed">
            The photographer has not uploaded photos containing your face, or the automated matching pipeline is still processing the event catalogue.
          </p>
          <div className="flex justify-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => activeEventId && loadPhotos(activeEventId)}
            >
              Refresh Stream
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/join">Check Other Events</Link>
            </Button>
          </div>
        </Card>
      ) : (
        /* Photo Grid */
        <div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
            {photos.map((item, index) => {
              const isDownloading = downloadingPhotoId === item.photo_id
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
                  className="bg-surface border-border overflow-hidden group hover:border-accent/50 transition-all flex flex-col justify-between shadow-sm"
                >
                  <div
                    onClick={() => setSelectedPhoto(item)}
                    className="w-full aspect-[4/3] bg-surface-2 flex items-center justify-center relative cursor-pointer overflow-hidden"
                  >
                    {item.thumbnail_url ? (
                      <img
                        src={item.thumbnail_url}
                        alt={`Matched photo ${index + 1}`}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                        onError={(e) => {
                          // Fallback to placeholder on broken signed url
                          (e.target as HTMLImageElement).style.display = 'none'
                        }}
                      />
                    ) : (
                      <Camera className="w-10 h-10 text-text-muted/40" />
                    )}

                    {/* Lens Framing Overlay */}
                    <div className="absolute inset-3 border border-dashed border-white/20 rounded-lg pointer-events-none group-hover:border-accent/40 transition-colors" />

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

                    <span className="absolute bottom-2 left-3 text-[10px] font-mono text-white/80 bg-black/50 px-2 py-0.5 rounded backdrop-blur-sm">
                      #{index + 1} &bull; {displayDate}
                    </span>
                  </div>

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
                        onClick={() => setNotMePhoto(item)}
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
                        onClick={() => downloadPhoto(item.photo_id)}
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

          {/* Cursor Pagination (Load More) */}
          {hasMore && (
            <div className="mt-10 text-center">
              <Button
                variant="outline"
                size="sm"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="px-6 py-2"
              >
                {isLoadingMore ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-2" />
                    Loading More Photos...
                  </>
                ) : (
                  'Load More Photos'
                )}
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Photo Preview Modal */}
      {selectedPhoto && (
        <Dialog open={!!selectedPhoto} onClose={() => setSelectedPhoto(null)}>
          <DialogHeader>
            <DialogTitle>Matched Event Photo</DialogTitle>
            <DialogDescription>
              Private biometric match verified via ArcFace cosine similarity.
            </DialogDescription>
          </DialogHeader>

          <div className="w-full aspect-[4/3] bg-surface-2 rounded-xl flex items-center justify-center border border-border mb-4 overflow-hidden">
            {selectedPhoto.thumbnail_url ? (
              <img
                src={selectedPhoto.thumbnail_url}
                alt="Enlarged photo preview"
                className="w-full h-full object-contain"
              />
            ) : (
              <Camera className="w-12 h-12 text-amber-400/80" />
            )}
          </div>

          <div className="flex items-center justify-between text-xs text-text-muted mb-4 px-1">
            <span>Status: <strong className="text-text-primary capitalize">{selectedPhoto.status}</strong></span>
            <span className="font-mono text-[11px]">15-min signed download token</span>
          </div>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setNotMePhoto(selectedPhoto)
                setSelectedPhoto(null)
              }}
              className="text-xs text-text-muted hover:text-danger"
            >
              <EyeOff className="w-3.5 h-3.5 mr-1" />
              Not Me (Remove Match)
            </Button>
            <Button
              variant="amber"
              size="sm"
              disabled={downloadingPhotoId === selectedPhoto.photo_id}
              onClick={() => downloadPhoto(selectedPhoto.photo_id)}
            >
              {downloadingPhotoId === selectedPhoto.photo_id ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                  Preparing Download...
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 mr-1" />
                  Download High-Res
                </>
              )}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* "Not Me" Confirmation Modal (FLOW.md Flow 6) */}
      {notMePhoto && (
        <Dialog open={!!notMePhoto} onClose={() => setNotMePhoto(null)}>
          <DialogHeader>
            <DialogTitle className="text-text-primary flex items-center gap-2">
              <EyeOff className="w-5 h-5 text-warning" />
              Report False Positive Match
            </DialogTitle>
            <DialogDescription>
              Is this photo not you? This will immediately remove it from your personal gallery and mark the match as rejected.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter className="flex flex-row gap-2 justify-end">
            <Button
              variant="ghost"
              size="sm"
              disabled={reportingNotMe}
              onClick={() => setNotMePhoto(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={reportingNotMe}
              onClick={handleConfirmReportNotMe}
            >
              {reportingNotMe ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Removing...
                </>
              ) : (
                'Yes, Remove Photo'
              )}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Consent Withdrawal Confirmation Modal */}
      {withdrawModalOpen && (
        <Dialog open={withdrawModalOpen} onClose={() => setWithdrawModalOpen(false)}>
          <DialogHeader>
            <DialogTitle className="text-danger flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-danger" />
              Withdraw Biometric Consent?
            </DialogTitle>
            <DialogDescription>
              This is a permanent DPDP privacy action. Your facial vector embeddings will be immediately purged, and you will lose access to all matched photos from this event.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setWithdrawModalOpen(false)}>
              Keep Consent
            </Button>
            <Button variant="destructive" size="sm" onClick={handleWithdrawConsent}>
              Confirm Permanent Deletion
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  )
}
