import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Aperture,
  Download,
  ShieldCheck,
  EyeOff,
  AlertTriangle,
  Camera,
  Trash2,
  Loader2,
  Calendar,
  CheckSquare,
  HelpCircle,
  X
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
import { EmptyState } from '../components/EmptyState'
import { PhotoGrid } from '../components/PhotoGrid'
import { Lightbox } from '../components/Lightbox'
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
    setError,
    hasMore,
    lightboxIndex,
    downloadingPhotoId,
    isSelectionMode,
    selectedIds,
    batchProgress,
    feedbackNotice,
    setFeedbackNotice,
    loadPhotos,
    loadMore,
    reportNotMe,
    downloadPhoto,
    setSelectedPhoto,
    setLightboxIndex,
    setIsSelectionMode,
    toggleSelect,
    selectAll,
    deselectAll,
    downloadBatchSelected,
    submitInquiry,
    withdrawUserConsent
  } = useMatches(urlEventId || undefined)

  const { myMemberships, fetchMyMemberships } = useMembership()
  const [activeEventId, setActiveEventId] = useState<string | null>(urlEventId)
  const [notMePhoto, setNotMePhoto] = useState<MyPhotoItem | null>(null)
  const [reportingNotMe, setReportingNotMe] = useState(false)
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false)
  const [withdrawingConsent, setWithdrawingConsent] = useState(false)
  const [withdrawn, setWithdrawn] = useState(false)

  // Missing Photo inquiry state
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false)
  const [inquiryMessage, setInquiryMessage] = useState('')
  const [submittingInquiry, setSubmittingInquiry] = useState(false)
  const [inquirySuccess, setInquirySuccess] = useState(false)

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
    setIsSelectionMode(false)
    deselectAll()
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

  const handleWithdrawConsent = async () => {
    if (!activeEventId) return
    setWithdrawingConsent(true)
    const success = await withdrawUserConsent(activeEventId)
    setWithdrawingConsent(false)
    if (success) {
      setWithdrawn(true)
      setWithdrawModalOpen(false)
    }
  }

  const handleSubmitInquiry = async () => {
    if (!inquiryMessage.trim()) return
    setSubmittingInquiry(true)
    const success = await submitInquiry('missing_photo', inquiryMessage)
    setSubmittingInquiry(false)
    if (success) {
      setInquirySuccess(true)
      setInquiryMessage('')
      setTimeout(() => {
        setInquirySuccess(false)
        setInquiryModalOpen(false)
      }, 2000)
    }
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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 relative pb-24">
      {/* Stream Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 reveal-up">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-text-muted">Private photo gallery</span>
            <span className="text-border">&middot;</span>
            <Badge variant="success" className="text-[11px]">
              Row-level isolated
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-text-primary">
            {activeEventName}
          </h1>
          <p className="text-sm text-text-secondary mt-1">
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
              className="bg-surface-2 border border-border rounded-[10px] text-xs px-3 py-2 text-text-primary focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {myMemberships.map((m) => (
                <option key={m.events?.id} value={m.events?.id}>
                  {m.events?.name}
                </option>
              ))}
            </select>
          )}

          {photos.length > 0 && (
            <>
              <Button
                variant={isSelectionMode ? 'amber' : 'outline'}
                size="sm"
                onClick={() => {
                  setIsSelectionMode(!isSelectionMode)
                  if (isSelectionMode) deselectAll()
                }}
              >
                <CheckSquare className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                {isSelectionMode ? 'Cancel Selection' : 'Select'}
              </Button>

              <Badge variant="amber" className="text-xs py-1 px-2.5 tabular-figures">
                <Aperture className="w-3.5 h-3.5 mr-1" strokeWidth={1.5} />
                {totalCount} Matches Found
              </Badge>
            </>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setWithdrawModalOpen(true)}
            className="text-text-secondary hover:text-danger"
          >
            Withdraw Consent
          </Button>
        </div>
      </div>

      {/* Privacy Guarantee Pill */}
      <div className="mb-8 p-4 rounded-xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-secondary">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" strokeWidth={1.5} />
          <span>
            Uploaded originals use 15-minute signed URLs; Drive-linked photos download in full original quality via authenticated proxy.
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setInquiryModalOpen(true)}
            className="text-xs text-accent hover:text-accent-hover flex items-center gap-1.5 font-medium transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.5} />
            Missing a photo?
          </button>
          <span className="font-mono text-xs text-text-muted shrink-0">
            DPDP C-SEC-04
          </span>
        </div>
      </div>

      {/* Adaptive Feedback Calibration Toast */}
      {feedbackNotice && (
        <div
          role="status"
          className="mb-6 p-4 rounded-xl bg-success/10 border border-success/30 text-success text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{feedbackNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackNotice?.(null)}
            className="text-success/80 hover:text-success p-1"
            aria-label="Dismiss feedback notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/25 text-danger text-xs flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError?.(null)}
            className="text-danger/80 hover:text-danger p-1"
            aria-label="Dismiss error"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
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
        /* Empty State: No joined events */
        <EmptyState
          icon={Calendar}
          title="No Joined Events"
          description="Enter a join code from your event photographer to enroll and discover your photos."
          action={
            <Button variant="amber" size="sm" asChild>
              <Link to="/join">Join an Event</Link>
            </Button>
          }
        />
      ) : photos.length === 0 ? (
        /* Empty State: No matches in event */
        <EmptyState
          icon={Camera}
          title="No matched photos yet"
          description="The photographer has not uploaded photos containing your face, or the automated matching pipeline is still processing the event catalogue."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => activeEventId && loadPhotos(activeEventId)}
            >
              Refresh Stream
            </Button>
          }
          secondaryAction={
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setInquiryModalOpen(true)}
              className="text-amber-400 hover:text-amber-300"
            >
              Report Missing Photo
            </Button>
          }
        />
      ) : (
        /* Photo Grid with Multi-Select */
        <div>
          {isSelectionMode && (
            <div className="flex items-center justify-between mb-4 px-1 text-xs text-text-muted">
              <span>Click on photos to select or deselect</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={selectAll}
                  className="text-amber-400 hover:underline"
                >
                  Select All ({photos.length})
                </button>
                <span>&bull;</span>
                <button
                  type="button"
                  onClick={deselectAll}
                  className="text-text-muted hover:underline"
                >
                  Deselect All
                </button>
              </div>
            </div>
          )}

          <PhotoGrid
            photos={photos}
            onPhotoClick={(photo, index) => {
              setSelectedPhoto(photo)
              setLightboxIndex(index)
            }}
            onDownload={downloadPhoto}
            onReportNotMe={(photo) => setNotMePhoto(photo)}
            downloadingPhotoId={downloadingPhotoId}
            isSelectionMode={isSelectionMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />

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

      {/* Floating Multi-Select Action Bar */}
      {isSelectionMode && selectedIds.size > 0 && (
        <div className="fixed bottom-4 left-4 right-4 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 z-40 bg-surface border border-accent/40 shadow-2xl rounded-xl px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-center gap-2 sm:gap-4 text-xs dialog-enter">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-accent" />
            <span className="font-medium text-text-primary tabular-figures">
              {selectedIds.size} photo{selectedIds.size > 1 ? 's' : ''} selected
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-border" />

          <Button
            variant="amber"
            size="sm"
            disabled={batchProgress.isDownloading}
            onClick={downloadBatchSelected}
            className="text-xs"
          >
            {batchProgress.isDownloading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                Downloading ({batchProgress.completed}/{batchProgress.total})...
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Selected ({selectedIds.size})
              </>
            )}
          </Button>

          <Button
            variant="ghost"
            size="sm"
            disabled={batchProgress.isDownloading}
            onClick={deselectAll}
            className="text-xs text-text-muted hover:text-text-primary"
          >
            Deselect
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsSelectionMode(false)
              deselectAll()
            }}
            className="h-7 w-7 text-text-muted hover:text-text-primary"
            aria-label="Close selection bar"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}

      {/* Lightbox High-Resolution Full-Screen Viewer */}
      {lightboxIndex !== null && (
        <Lightbox
          photos={photos}
          currentIndex={lightboxIndex}
          isOpen={lightboxIndex !== null}
          onClose={() => {
            setLightboxIndex(null)
            setSelectedPhoto(null)
          }}
          onNavigate={(newIdx) => {
            setLightboxIndex(newIdx)
            setSelectedPhoto(photos[newIdx] || null)
          }}
          onDownload={downloadPhoto}
          onReportNotMe={(photo) => {
            setNotMePhoto(photo)
            setLightboxIndex(null)
            setSelectedPhoto(null)
          }}
          isDownloading={downloadingPhotoId === (photos[lightboxIndex]?.photo_id || '')}
        />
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

      {/* Missing Photo Feedback Modal (FEATURE.md §7) */}
      {inquiryModalOpen && (
        <Dialog open={inquiryModalOpen} onClose={() => setInquiryModalOpen(false)}>
          <DialogHeader>
            <DialogTitle className="text-text-primary flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-amber-400" />
              Report Missing Photos
            </DialogTitle>
            <DialogDescription>
              Notice any photos of you from the event that didn't appear in your stream? Describe where you were so the photographer can review uncertain matches.
            </DialogDescription>
          </DialogHeader>

          {inquirySuccess ? (
            <div className="py-6 text-center">
              <div className="w-10 h-10 rounded-full bg-success/15 border border-success/30 text-success flex items-center justify-center mx-auto mb-2">
                <CheckSquare className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-text-primary">Inquiry Sent to Photographer</p>
              <p className="text-[11px] text-text-muted mt-1">
                The photographer will check the review queue for matches matching your description.
              </p>
            </div>
          ) : (
            <div className="my-2 space-y-3">
              <label htmlFor="inquiry-message" className="text-xs text-text-muted block">
                Description / Context
              </label>
              <textarea
                id="inquiry-message"
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                placeholder="e.g., I was standing near the entrance around 8:30 PM wearing a navy blue blazer..."
                rows={3}
                className="w-full bg-surface-2 border border-border rounded-xl p-3 text-xs text-text-primary placeholder:text-text-muted/50 focus:outline-none focus:ring-1 focus:ring-accent resize-none"
              />
            </div>
          )}

          {!inquirySuccess && (
            <DialogFooter className="flex flex-row gap-2 justify-end">
              <Button
                variant="ghost"
                size="sm"
                disabled={submittingInquiry}
                onClick={() => setInquiryModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="amber"
                size="sm"
                disabled={submittingInquiry || !inquiryMessage.trim()}
                onClick={handleSubmitInquiry}
              >
                {submittingInquiry ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  'Submit Inquiry'
                )}
              </Button>
            </DialogFooter>
          )}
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
              This is a permanent DPDP privacy action. Only your facial vector embeddings and personal match links will be purged, and you will lose access to your matched gallery here — the photographer&rsquo;s original photos and other guests&rsquo; access remain untouched.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              disabled={withdrawingConsent}
              onClick={() => setWithdrawModalOpen(false)}
            >
              Keep Consent
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={withdrawingConsent}
              onClick={handleWithdrawConsent}
            >
              {withdrawingConsent ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                  Purging Biometrics...
                </>
              ) : (
                'Confirm Permanent Deletion'
              )}
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Floating Viewport Toast for Scrolled Feedback / Errors */}
      {error && (
        <div
          role="status"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 p-3.5 rounded-xl bg-surface border border-danger/40 text-danger text-xs flex items-center justify-between gap-3 shadow-2xl dialog-enter"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
            <span className="break-words">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError?.(null)}
            className="text-danger/80 hover:text-danger p-1 shrink-0"
            aria-label="Dismiss toast error"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  )
}
