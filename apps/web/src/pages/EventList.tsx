import { Link } from 'react-router-dom'
import { Plus, Calendar, Camera } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

export function EventList() {
  const { profile } = useAuth()

  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">My Events</h1>
          <p className="text-sm text-text-muted mt-1">
            Welcome back, {profile?.display_name || 'Photographer'}. Manage your event photo sessions.
          </p>
        </div>

        <Link
          to="/events/create"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-medium transition-colors shadow-sm self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          Create New Event
        </Link>
      </div>

      {/* Empty State / Placeholder for Day 4 */}
      <div className="p-12 rounded-2xl bg-surface border border-border border-dashed text-center flex flex-col items-center justify-center">
        <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-border flex items-center justify-center text-text-muted mb-4">
          <Calendar className="w-7 h-7" />
        </div>
        <h3 className="font-semibold text-text-primary text-base mb-1">No events created yet</h3>
        <p className="text-sm text-text-muted max-w-sm mb-6">
          Create your first private photo event to generate an invite code and begin uploading photos.
        </p>
        <Link
          to="/events/create"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-surface-2 hover:bg-border border border-border text-xs font-mono text-text-primary transition-colors"
        >
          <Camera className="w-3.5 h-3.5 text-accent" />
          <span>Day 4 Feature: Event Creation</span>
        </Link>
      </div>
    </div>
  )
}
