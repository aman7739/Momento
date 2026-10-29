import React, { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Plus,
  Calendar,
  Camera,
  ArrowRight,
  Clock,
  Search,
  Upload,
  Users,
  Sparkles
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useEvent } from '../hooks/useEvent'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Input } from '../components/ui/input'

export const EventList: React.FC = () => {
  const { profile } = useAuth()
  const { events, loading, error, fetchMyEvents } = useEvent()
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all')

  useEffect(() => {
    fetchMyEvents()
  }, [fetchMyEvents])

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const matchesSearch = ev.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesStatus = statusFilter === 'all' || ev.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [events, searchQuery, statusFilter])

  const stats = useMemo(() => {
    const total = events.length
    const active = events.filter((e) => e.status === 'active').length
    const closed = events.filter((e) => e.status === 'closed').length
    return { total, active, closed }
  }, [events])

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-amber-400">PHOTOGRAPHER CONSOLE</span>
            <span className="text-border">&bull;</span>
            <span className="text-xs font-mono text-text-muted">SESSION DISCOVERY</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary">
            My Event Sessions
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Welcome back, {profile?.display_name || 'Photographer'}. Manage private galleries and guest access.
          </p>
        </div>

        <Button variant="amber" size="default" asChild className="self-start sm:self-auto">
          <Link to="/events/create">
            <Plus className="w-4 h-4 mr-1.5" />
            Create New Event
          </Link>
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <Card className="bg-surface/80 border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Total Photo Sessions</span>
            <Camera className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-text-primary tabular-nums">
            {stats.total}
          </div>
          <p className="text-[11px] text-text-muted mt-1 font-mono">
            {stats.active} active &bull; {stats.closed} closed
          </p>
        </Card>

        <Card className="bg-surface/80 border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Active Invites</span>
            <Users className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold font-mono text-text-primary tabular-nums">
            {stats.active}
          </div>
          <p className="text-[11px] text-text-muted mt-1 font-mono">
            Accepting guest join requests
          </p>
        </Card>

        <Card className="bg-surface/80 border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Privacy Protocol</span>
            <Sparkles className="w-4 h-4 text-success" />
          </div>
          <div className="text-base sm:text-lg font-bold text-success mt-1">
            Strict RLS Enforced
          </div>
          <p className="text-[11px] text-text-muted mt-1">
            Zero-knowledge cross-guest privacy
          </p>
        </Card>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            id="event-search"
            name="search"
            aria-label="Search events by title"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search events by title…"
            className="pl-10 h-10"
          />
        </div>

        <div className="flex items-center gap-1.5 self-end sm:self-auto bg-surface-2 p-1 rounded-xl border border-border">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              statusFilter === 'all'
                ? 'bg-surface text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            All ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              statusFilter === 'active'
                ? 'bg-surface text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            Active ({stats.active})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('closed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              statusFilter === 'closed'
                ? 'bg-surface text-text-primary shadow-sm'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            Closed ({stats.closed})
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/30 text-danger text-xs font-medium">
          {error}
        </div>
      )}

      {/* Events Grid */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-mono text-text-muted">Loading your event catalog…</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="p-12 md:p-16 rounded-2xl bg-surface border border-border border-dashed text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-surface-2 border border-border flex items-center justify-center text-text-muted mb-4">
            <Calendar className="w-7 h-7 text-amber-400" />
          </div>
          <h3 className="font-bold text-text-primary text-lg mb-1">
            {searchQuery ? 'No matching events found' : 'No photo events created yet'}
          </h3>
          <p className="text-xs sm:text-sm text-text-muted max-w-sm mb-6 leading-relaxed">
            {searchQuery
              ? `No events matching "${searchQuery}". Try adjusting your search query or filter.`
              : 'Create your first event session to generate an unambiguous guest join code and unlock the bulk photo uploader.'}
          </p>
          {searchQuery ? (
            <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
              Clear Search
            </Button>
          ) : (
            <Button variant="amber" size="default" asChild>
              <Link to="/events/create">
                <Plus className="w-4 h-4 mr-1.5" />
                Create First Event
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredEvents.map((event) => (
            <Card
              key={event.id}
              className="bg-surface border-border hover:border-accent/40 rounded-2xl p-6 transition-all flex flex-col justify-between group shadow-sm hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <Badge
                    variant={
                      event.status === 'active'
                        ? 'success'
                        : event.status === 'closed'
                        ? 'warning'
                        : 'secondary'
                    }
                  >
                    {event.status}
                  </Badge>

                  <span className="text-xs font-mono text-text-muted flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {new Date(event.created_at).toLocaleDateString()}
                  </span>
                </div>

                <h3 className="text-lg font-bold text-text-primary group-hover:text-accent transition-colors line-clamp-1 mb-2">
                  {event.name}
                </h3>

                <div className="flex items-center gap-2 text-xs text-text-muted mb-6">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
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

              <div className="pt-4 border-t border-border/70 flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" asChild className="text-xs">
                  <Link to={`/events/${event.id}/upload`}>
                    <Upload className="w-3.5 h-3.5 mr-1 text-accent" />
                    Upload
                  </Link>
                </Button>

                <Button variant="secondary" size="sm" asChild className="text-xs">
                  <Link to={`/events/${event.id}`}>
                    Manage
                    <ArrowRight className="w-3 h-3 ml-1" />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
