import React, { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import { useReviewQueue } from '../hooks/useReviewQueue'
import {
  ArrowLeft,
  CheckCheck,
  ShieldAlert,
  RefreshCw,
  AlertCircle
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Badge } from '../components/ui/badge'
import { Card } from '../components/ui/card'
import { Dialog, DialogHeader, DialogTitle } from '../components/ui/dialog'
import { EmptyState } from '../components/EmptyState'
import { ReviewCard } from '../components/ReviewCard'

export const ReviewQueue: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const { currentEvent, fetchEvent } = useEvent()
  const {
    items,
    totalCount,
    loading,
    actionLoading,
    error,
    fetchQueue,
    moderate
  } = useReviewQueue()

  const [inspectUrl, setInspectUrl] = useState<string | null>(null)
  const [successBanner, setSuccessBanner] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      fetchEvent(id)
      fetchQueue(id)
    }
  }, [id, fetchEvent, fetchQueue])

  const handleAccept = async (matchId: string) => {
    const item = items.find((i) => i.match_id === matchId)
    const guestName = item?.guest_name || 'Guest'
    const result = await moderate(matchId, 'accept')
    if (result.success) {
      setSuccessBanner(`Accepted match for ${guestName}. Photo added to guest gallery.`)
      setTimeout(() => setSuccessBanner(null), 4000)
    }
  }

  const handleReject = async (matchId: string) => {
    const item = items.find((i) => i.match_id === matchId)
    const guestName = item?.guest_name || 'Guest'
    const result = await moderate(matchId, 'reject')
    if (result.success) {
      setSuccessBanner(`Rejected match for ${guestName}. Match dismissed.`)
      setTimeout(() => setSuccessBanner(null), 4000)
    }
  }

  if (loading && items.length === 0) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono text-text-muted">Loading review queue…</p>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
      {/* Top Navigation */}
      <div className="mb-6 flex items-center justify-between">
        <Link
          to={id ? `/events/${id}` : '/events'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg p-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Event Dashboard</span>
        </Link>

        {id && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => fetchQueue(id)}
            disabled={loading}
            className="text-xs text-text-muted hover:text-text-primary"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        )}
      </div>

      {/* Header Banner */}
      <Card className="bg-surface/90 border-border p-6 md:p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <Badge variant="warning" className="font-mono">
                Review Queue
              </Badge>
              <span className="text-xs font-mono text-text-muted">
                Confidence Band: 0.35 – 0.50
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary mb-2 text-pretty">
              {currentEvent ? currentEvent.name : 'Photo Discovery'} — Match Moderation
            </h1>

            <p className="text-xs text-text-muted max-w-2xl leading-relaxed">
              Uncertain face matches flagged by the ArcFace two-threshold engine (ADR-005).
              Review the detected face bounding box and confirm if the person is the enrolled guest.
              All actions are recorded in the immutable audit log.
            </p>
          </div>

          <div className="flex items-center gap-4 self-start md:self-auto bg-surface-2 p-4 rounded-xl border border-border">
            <div className="text-right">
              <div className="text-2xl font-bold font-mono text-warning tabular-nums">
                {totalCount}
              </div>
              <div className="text-[11px] text-text-muted font-medium">Pending Review</div>
            </div>
            <ShieldAlert className="w-8 h-8 text-warning/80" />
          </div>
        </div>
      </Card>

      {/* Temporary Success Notification */}
      {successBanner && (
        <div
          role="status"
          className="mb-6 p-4 rounded-xl bg-success/10 border border-success/30 text-success text-xs flex items-center gap-2 animate-in fade-in"
        >
          <CheckCheck className="w-4 h-4 flex-shrink-0" />
          <span>{successBanner}</span>
        </div>
      )}

      {/* Error Notice */}
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Queue Grid or Clean Empty State */}
      {items.length === 0 ? (
        <EmptyState
          icon={CheckCheck}
          title="Review Queue is Clean"
          description="All uncertain matches for this event have been moderated. Guests with approved matches can view and download their photos in their private discovery gallery."
          action={
            <Button asChild variant="amber" size="sm">
              <Link to={id ? `/events/${id}` : '/events'}>
                Return to Event Dashboard
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => (
            <ReviewCard
              key={item.match_id}
              item={item}
              isLoading={actionLoading === item.match_id}
              onAccept={handleAccept}
              onReject={handleReject}
              onInspectPhoto={(url) => setInspectUrl(url)}
            />
          ))}
        </div>
      )}

      {/* Modal Photo Inspection Dialog */}
      <Dialog
        open={!!inspectUrl}
        onClose={() => setInspectUrl(null)}
        className="max-w-4xl p-4 bg-surface border-border"
      >
        <DialogHeader>
          <DialogTitle className="text-sm font-medium text-text-primary">
            Candidate Photo Inspection
          </DialogTitle>
        </DialogHeader>
        {inspectUrl && (
          <div className="relative mt-2 flex items-center justify-center overflow-hidden rounded-lg bg-black/60">
            <img
              src={inspectUrl}
              alt="Candidate high-resolution inspection"
              className="max-h-[75vh] w-auto max-w-full object-contain"
            />
          </div>
        )}
      </Dialog>
    </div>
  )
}
