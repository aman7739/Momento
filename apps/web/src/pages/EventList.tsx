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
  Lock,
  MessageSquare,
  MapPin,
  Phone,
  Mail,
  RefreshCw
} from 'lucide-react'
import { useEvent } from '../hooks/useEvent'
import { useAuth } from '../hooks/useAuth'
import {
  buildWhatsAppLeadUrl,
  checkIsLeadAdmin,
  fetchBookingLeads,
  updateBookingLeadStatus
} from '../lib/leads'
import type { BookingLeadRecord, BookingLeadStatus } from '../types/database'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Input } from '../components/ui/input'
import { EmptyState } from '../components/EmptyState'

export const EventList: React.FC = () => {
  const { events, loading, error, fetchMyEvents } = useEvent()
  const { isPhotographer } = useAuth()
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'closed'>('all')
  const [isLeadAdmin, setIsLeadAdmin] = useState(false)
  const [leads, setLeads] = useState<BookingLeadRecord[]>([])
  const [loadingLeads, setLoadingLeads] = useState(false)
  const canViewLeads = isPhotographer || isLeadAdmin

  useEffect(() => {
    fetchMyEvents()
  }, [fetchMyEvents])

  const loadLeadsIfAuthorized = async () => {
    setLoadingLeads(true)
    const { leads: rows } = await fetchBookingLeads()
    setLeads(rows)
    setLoadingLeads(false)
  }

  useEffect(() => {
    let active = true
    const initLeads = async () => {
      const adminAllowed = isPhotographer ? true : await checkIsLeadAdmin()
      if (!active || !adminAllowed) return
      if (!isPhotographer) setIsLeadAdmin(true)
      const { leads: rows } = await fetchBookingLeads()
      if (active) setLeads(rows)
    }
    void initLeads()
    return () => {
      active = false
    }
  }, [isPhotographer])

  const handleLeadStatusChange = async (leadId: string, nextStatus: BookingLeadStatus) => {
    setLeads((prev) =>
      prev.map((item) => (item.id === leadId ? { ...item, status: nextStatus } : item))
    )
    const { success } = await updateBookingLeadStatus(leadId, nextStatus)
    if (!success) {
      void loadLeadsIfAuthorized()
    }
  }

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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 md:py-12 reveal-up">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-mono text-text-muted mb-1">
            Photographer workspace
          </p>
          <h1 className="text-2xl md:text-3xl font-medium tracking-tight text-text-primary">
            Event Sessions
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Manage private galleries, guest access requests, and upload queues.
          </p>
        </div>

        <Button variant="amber" size="default" asChild className="self-start sm:self-auto">
          <Link to="/events/create">
            <Plus className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
            Create New Event
          </Link>
        </Button>
      </div>

      {/* Numeric Session Stats Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <Card className="bg-surface border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-secondary mb-2">
            <span>Total sessions</span>
            <Camera className="w-4 h-4 text-text-muted" strokeWidth={1.5} />
          </div>
          <div className="text-3xl font-medium font-mono text-text-primary tabular-figures">
            {stats.total}
          </div>
          <p className="text-xs text-text-muted mt-1 font-mono tabular-figures">
            {stats.active} active &middot; {stats.closed} closed
          </p>
        </Card>

        <Card className="bg-surface border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-secondary mb-2">
            <span>Active invites</span>
            <Users className="w-4 h-4 text-accent" strokeWidth={1.5} />
          </div>
          <div className="text-3xl font-medium font-mono text-accent tabular-figures">
            {stats.active}
          </div>
          <p className="text-xs text-text-muted mt-1">
            Accepting guest join requests
          </p>
        </Card>

        <Card className="bg-surface border-border p-5">
          <div className="flex items-center justify-between text-xs text-text-secondary mb-2">
            <span>Closed galleries</span>
            <Lock className="w-4 h-4 text-text-muted" strokeWidth={1.5} />
          </div>
          <div className="text-3xl font-medium font-mono text-text-primary tabular-figures">
            {stats.closed}
          </div>
          <p className="text-xs text-text-muted mt-1">
            Read-only for approved guests
          </p>
        </Card>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
          <Input
            id="event-search"
            name="search"
            aria-label="Search events by title"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search events"
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-1 self-end sm:self-auto bg-surface-2 p-1 rounded-[10px] border border-border">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-[background-color,color] duration-150 ease-out tabular-figures cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-surface text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            All ({stats.total})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-[background-color,color] duration-150 ease-out tabular-figures cursor-pointer ${
              statusFilter === 'active'
                ? 'bg-surface text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Active ({stats.active})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('closed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-[background-color,color] duration-150 ease-out tabular-figures cursor-pointer ${
              statusFilter === 'closed'
                ? 'bg-surface text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            Closed ({stats.closed})
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/25 text-danger text-sm">
          {error}
        </div>
      )}

      {/* Events Grid */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center gap-3">
          <div className="w-7 h-7 border-2 border-accent border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-mono text-text-muted">Loading event sessions…</p>
        </div>
      ) : filteredEvents.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={searchQuery ? 'No matching events found' : 'No photo events created yet'}
          description={
            searchQuery
              ? `No events matching "${searchQuery}". Try adjusting your search query or filter.`
              : 'Create your first event session to generate a guest QR pass and open the photo uploader.'
          }
          action={
            searchQuery ? (
              <Button variant="outline" size="sm" onClick={() => setSearchQuery('')}>
                Clear Search
              </Button>
            ) : (
              <Button variant="amber" size="default" asChild>
                <Link to="/events/create">
                  <Plus className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                  Create First Event
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredEvents.map((event) => (
            <Card
              key={event.id}
              className="bg-surface border-border hover:border-text-muted/40 p-6 transition-colors duration-150 ease-out flex flex-col justify-between group"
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

                  <span className="text-xs font-mono text-text-muted flex items-center gap-1 tabular-figures">
                    <Clock className="w-3.5 h-3.5" strokeWidth={1.5} />
                    {new Date(event.created_at).toLocaleDateString()}
                  </span>
                </div>

                <h3 className="text-lg font-medium text-text-primary group-hover:text-accent transition-colors duration-150 line-clamp-1 mb-2">
                  {event.name}
                </h3>

                <div className="flex items-center gap-2 text-xs text-text-secondary mb-6">
                  <Calendar className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.5} />
                  <span className="tabular-figures">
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

              <div className="pt-4 border-t border-border flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/events/${event.id}/upload`}>
                    <Upload className="w-4 h-4 mr-1.5 text-text-secondary" strokeWidth={1.5} />
                    Upload
                  </Link>
                </Button>

                <Button variant="secondary" size="sm" asChild>
                  <Link to={`/events/${event.id}`}>
                    Manage
                    <ArrowRight className="w-3.5 h-3.5 ml-1" strokeWidth={1.5} />
                  </Link>
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Marketplace Client Booking Inquiries Inbox (visible to all registered photographers) */}
      {canViewLeads && (
        <section className="mt-12 pt-10 border-t border-border" aria-labelledby="studio-leads-heading">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-mono text-text-muted mb-1">
                Marketplace inquiries
              </p>
              <h2
                id="studio-leads-heading"
                className="text-xl font-medium tracking-tight text-text-primary"
              >
                Client Booking Inquiries ({leads.length})
              </h2>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void loadLeadsIfAuthorized()}
              disabled={loadingLeads}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 mr-1.5 ${loadingLeads ? 'animate-spin' : ''}`}
                strokeWidth={1.5}
              />
              Refresh
            </Button>
          </div>

          {leads.length === 0 ? (
            <Card className="bg-surface border-border p-6 text-sm text-text-secondary">
              No client booking inquiries received yet.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {leads.map((lead) => (
                <Card key={lead.id} className="bg-surface border-border p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-medium text-text-primary truncate">
                        {lead.full_name}
                      </h3>
                      <p className="text-xs text-text-secondary mt-0.5">
                        {lead.event_type} &middot;{' '}
                        <span className="font-mono text-accent">{lead.price_range}</span>
                      </p>
                    </div>

                    <select
                      aria-label={`Lead status for ${lead.full_name}`}
                      value={lead.status}
                      onChange={(e) =>
                        void handleLeadStatusChange(lead.id, e.target.value as BookingLeadStatus)
                      }
                      className="rounded-lg bg-surface-2 border border-border px-2.5 py-1 text-xs font-mono text-text-primary focus:outline-none focus:border-accent cursor-pointer"
                    >
                      <option value="new">New</option>
                      <option value="contacted">Contacted</option>
                      <option value="booked">Booked</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-text-secondary">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{lead.event_location}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono tabular-figures">
                      <Calendar className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                      <span className="truncate">{lead.event_date_text}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono tabular-figures">
                      <Phone className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                      <span>
                        {lead.phone_country_code} {lead.phone_number}
                      </span>
                    </div>
                    {lead.email && (
                      <div className="flex items-center gap-1.5 truncate">
                        <Mail className="w-3.5 h-3.5 text-text-muted shrink-0" strokeWidth={1.5} />
                        <span className="truncate">{lead.email}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-text-muted tabular-figures">
                      {new Date(lead.created_at).toLocaleDateString()}
                    </span>
                    <a
                      href={buildWhatsAppLeadUrl(lead)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-success text-success-ink text-xs font-medium hover:opacity-90 transition-opacity"
                    >
                      <MessageSquare className="w-3.5 h-3.5" strokeWidth={1.5} />
                      WhatsApp details
                    </a>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
