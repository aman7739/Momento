import { useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import {
  ArrowLeft,
  Calendar,
  Camera,
  Users,
  Sparkles,
  ShieldAlert,
  Upload,
  CheckCircle2,
  Clock
} from 'lucide-react'

export function EventDetail() {
  const { id } = useParams<{ id: string }>()
  const { currentEvent, loading, error, fetchEvent } = useEvent()

  useEffect(() => {
    if (id) {
      fetchEvent(id)
    }
  }, [id, fetchEvent])

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono text-text-muted">Loading event details...</p>
      </div>
    )
  }

  if (error || !currentEvent) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <div className="p-8 rounded-2xl bg-surface border border-border">
          <p className="text-danger mb-4">{error || 'Event not found'}</p>
          <Link
            to="/events"
            className="inline-flex items-center gap-2 text-xs font-semibold text-accent hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Events
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      {/* Navigation */}
      <div className="mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Events</span>
        </Link>
      </div>

      {/* Header */}
      <div className="bg-surface border border-border rounded-2xl p-6 md:p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-semibold border ${
                  currentEvent.status === 'active'
                    ? 'bg-success/15 border-success/30 text-success'
                    : 'bg-warning/15 border-warning/30 text-warning'
                }`}
              >
                {currentEvent.status}
              </span>

              <span className="text-xs text-text-muted font-mono flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Created {new Date(currentEvent.created_at).toLocaleDateString()}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary mb-2">
              {currentEvent.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                {currentEvent.event_date
                  ? new Date(currentEvent.event_date).toLocaleDateString(undefined, {
                      dateStyle: 'medium'
                    })
                  : 'No event date set'}
              </span>

              {currentEvent.code_expires_at && (
                <span className="flex items-center gap-1.5 font-mono">
                  Code expires: {new Date(currentEvent.code_expires_at).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto">
            <Link
              to={`/events/${currentEvent.id}/upload`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <Upload className="w-4 h-4" />
              Upload Photos
            </Link>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Event Photos</span>
            <Camera className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Week 2 photo pipeline</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Enrolled Guests</span>
            <Users className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Week 4 selfie enrollment</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Matched Faces</span>
            <Sparkles className="w-4 h-4 text-success" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Dual threshold &ge; 0.65</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Review Queue</span>
            <ShieldAlert className="w-4 h-4 text-warning" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Similarity 0.50 - 0.64</p>
        </div>
      </div>

      {/* Next Step Banner */}
      <div className="p-6 rounded-2xl bg-surface-2 border border-border flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-accent/20 border border-accent/30 flex items-center justify-center text-accent shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h4 className="font-semibold text-text-primary text-sm">Join Code Generated & Hashed</h4>
            <p className="text-xs text-text-muted">
              Guests can join using your invitation code. Coming in Day 5: Guest join approvals and RLS.
            </p>
          </div>
        </div>

        <Link
          to={`/events/${currentEvent.id}/upload`}
          className="px-4 py-2 rounded-xl bg-surface hover:bg-border border border-border text-xs font-semibold text-text-primary transition-colors whitespace-nowrap"
        >
          Prepare Upload
        </Link>
      </div>
    </div>
  )
}
