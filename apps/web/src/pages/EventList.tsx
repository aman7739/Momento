import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Plus, Calendar, Camera, ArrowRight, Clock } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useEvent } from '../hooks/useEvent'

export function EventList() {
  const { profile } = useAuth()
  const { events, loading, error, fetchMyEvents } = useEvent()

  useEffect(() => {
    fetchMyEvents()
  }, [fetchMyEvents])

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-text-primary">My Events</h1>
          <p className="text-sm text-text-muted mt-1">
            Welcome back, {profile?.display_name || 'Photographer'}. Manage your event photo sessions.
          </p>
        </div>

        <Link
          to="/events/create"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create New Event
        </Link>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-20 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-mono text-text-muted">Loading your events...</p>
        </div>
      ) : events.length === 0 ? (
        /* Empty State */
        <div className="p-12 md:p-16 rounded-2xl bg-surface border border-border border-dashed text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-border flex items-center justify-center text-text-muted mb-4">
            <Calendar className="w-7 h-7" />
          </div>
          <h3 className="font-semibold text-text-primary text-lg mb-1">No events created yet</h3>
          <p className="text-sm text-text-muted max-w-sm mb-6">
            Create your first private photo event to generate an invite code and begin uploading photos.
          </p>
          <Link
            to="/events/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Create Event Now
          </Link>
        </div>
      ) : (
        /* Event Cards Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {events.map((event) => (
            <div
              key={event.id}
              className="bg-surface border border-border hover:border-accent/40 rounded-2xl p-6 transition-all flex flex-col justify-between group shadow-sm"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-semibold border ${
                      event.status === 'active'
                        ? 'bg-success/15 border-success/30 text-success'
                        : event.status === 'closed'
                        ? 'bg-warning/15 border-warning/30 text-warning'
                        : 'bg-surface-2 border-border text-text-muted'
                    }`}
                  >
                    {event.status}
                  </span>

                  <span className="text-xs font-mono text-text-muted flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(event.created_at).toLocaleDateString()}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors line-clamp-1 mb-2">
                  {event.name}
                </h3>

                <div className="flex items-center gap-2 text-xs text-text-muted mb-6">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>
                    {event.event_date
                      ? new Date(event.event_date).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric'
                        })
                      : 'No date specified'}
                  </span>
                </div>
              </div>

              <div className="pt-4 border-t border-border flex items-center justify-between">
                <Link
                  to={`/events/${event.id}`}
                  className="text-xs font-semibold text-accent hover:underline flex items-center gap-1"
                >
                  <span>Manage Event</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>

                <Link
                  to={`/events/${event.id}/upload`}
                  className="p-2 rounded-lg bg-surface-2 hover:bg-border text-text-muted hover:text-text-primary transition-colors"
                  title="Upload photos"
                >
                  <Camera className="w-4 h-4" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
