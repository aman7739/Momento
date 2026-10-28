import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import type { CreateEventResult } from '../types/database'
import {
  Calendar,
  Sparkles,
  Copy,
  Check,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  Camera,
  AlertCircle
} from 'lucide-react'

export function CreateEvent() {
  const [name, setName] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [createdEvent, setCreatedEvent] = useState<CreateEventResult | null>(null)
  const [copied, setCopied] = useState(false)
  const { createEvent, loading, error } = useEvent()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    const { event, error: createErr } = await createEvent(name.trim(), eventDate || undefined)
    if (!createErr && event) {
      setCreatedEvent(event)
    }
  }

  const handleCopyCode = async () => {
    if (!createdEvent?.plain_code) return
    try {
      await navigator.clipboard.writeText(createdEvent.plain_code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch (err) {
      console.error('Failed to copy code:', err)
    }
  }

  // If event created, show the One-Time Code Display
  if (createdEvent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <div className="bg-surface border border-border rounded-2xl p-8 shadow-2xl">
          <div className="w-12 h-12 rounded-xl bg-success/20 border border-success/30 text-success flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-6 h-6" />
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-center text-text-primary mb-1">
            Event Created Successfully!
          </h2>
          <p className="text-sm text-text-muted text-center mb-6">
            "{createdEvent.name}" is now ready. Share the join code with your guests.
          </p>

          {/* One-time Code Box */}
          <div className="my-6 p-6 rounded-2xl bg-surface-2 border border-accent/40 text-center relative overflow-hidden">
            <div className="text-xs uppercase font-mono tracking-wider text-text-muted mb-2">
              Guest Invitation Code
            </div>
            <div className="text-4xl md:text-5xl font-mono font-bold tracking-[0.25em] text-accent select-all my-2">
              {createdEvent.plain_code}
            </div>

            <button
              onClick={handleCopyCode}
              className={`mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                copied
                  ? 'bg-success text-white'
                  : 'bg-accent hover:bg-accent-hover text-white shadow-sm'
              }`}
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>Code Copied to Clipboard</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Join Code</span>
                </>
              )}
            </button>
          </div>

          {/* Security Notice */}
          <div className="p-4 rounded-xl bg-warning/10 border border-warning/20 flex items-start gap-3 text-xs text-warning leading-relaxed mb-6">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-text-primary block mb-0.5">
                Save this code now — shown only once!
              </span>
              Under FaceFind's structural privacy architecture, our database stores only an irreversible SHA-256 hash. 
              Once you navigate away or refresh, this plain code cannot be retrieved again.
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <button
              onClick={() => navigate(`/events/${createdEvent.id}`)}
              className="w-full sm:flex-1 py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-all flex items-center justify-center gap-2 shadow-sm"
            >
              <span>Go to Event Dashboard</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => navigate('/events')}
              className="w-full sm:w-auto py-3 px-4 rounded-xl bg-surface-2 hover:bg-border border border-border text-text-muted hover:text-text-primary text-sm font-medium transition-colors"
            >
              All Events
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Creation Form
  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Events</span>
        </Link>
      </div>

      <div className="bg-surface border border-border rounded-2xl p-8 shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center mx-auto mb-4 font-bold text-xl">
            <Camera className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary">Create Photo Event</h1>
          <p className="text-sm text-text-muted mt-1">
            Setup a private event for guests to discover their photos
          </p>
        </div>

        {error && (
          <div className="mb-6 p-3.5 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-xs font-medium text-text-muted uppercase tracking-wider mb-1.5">
              Event Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rohit & Priya Wedding Reception"
              className="w-full px-4 py-2.5 rounded-xl bg-surface-2 border border-border text-text-primary placeholder:text-text-muted/60 text-sm focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-text-muted uppercase tracking-wider mb-1.5">
              Event Date (Optional)
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface-2 border border-border text-text-primary placeholder:text-text-muted/60 text-sm focus:outline-none focus:border-accent transition-colors"
              />
            </div>
            <p className="text-[11px] text-text-muted mt-1.5">
              Used to calculate default retention and expiry windows.
            </p>
          </div>

          <button
            type="submit"
            disabled={loading || !name.trim()}
            className="w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-50 mt-4"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Create Event & Generate Join Code</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
