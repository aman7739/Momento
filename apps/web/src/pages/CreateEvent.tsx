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
  AlertCircle,
  Upload
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertDescription, AlertTitle } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'

export const CreateEvent: React.FC = () => {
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

  // One-time code reveal view after creation
  if (createdEvent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12">
        <Card className="bg-surface border-border shadow-2xl p-6 sm:p-8">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Sparkles className="w-6 h-6" />
          </div>

          <h2 className="text-2xl font-extrabold tracking-tight text-center text-text-primary mb-1">
            Event Created Successfully
          </h2>
          <p className="text-xs sm:text-sm text-text-muted text-center mb-6 leading-relaxed">
            &ldquo;{createdEvent.name}&rdquo; is now ready. Save and share the one-time invite code below.
          </p>

          {/* One-time Code Display */}
          <div className="my-6 p-6 rounded-2xl bg-surface-2 border border-amber-500/30 text-center relative overflow-hidden">
            <div className="text-[11px] font-mono uppercase tracking-wider text-text-muted mb-2 font-semibold">
              Guest Invitation Code (One-Time Reveal)
            </div>
            <div className="text-4xl md:text-5xl font-mono font-black tracking-[0.2em] text-amber-400 select-all my-3 tabular-nums">
              {createdEvent.plain_code}
            </div>

            <Button
              type="button"
              variant={copied ? 'default' : 'amber'}
              size="sm"
              onClick={handleCopyCode}
              className="mt-2"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 mr-1.5" />
                  Code Copied to Clipboard
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 mr-1.5" />
                  Copy Join Code
                </>
              )}
            </Button>
          </div>

          {/* Security Notice */}
          <Alert variant="warning" className="mb-6">
            <ShieldAlert className="w-5 h-5" />
            <AlertTitle>Save this code now &mdash; shown only once</AlertTitle>
            <AlertDescription>
              Under FaceFind&rsquo;s privacy architecture, our database stores only an irreversible SHA-256 hash. If lost, you will need to generate a new invite code from the event console.
            </AlertDescription>
          </Alert>

          {/* Action Navigation */}
          <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
            <Button variant="amber" size="default" className="w-full sm:flex-1" asChild>
              <Link to={`/events/${createdEvent.id}/upload`}>
                <Upload className="w-4 h-4 mr-2" />
                Upload Photos Now
              </Link>
            </Button>
            <Button variant="outline" size="default" className="w-full sm:flex-1" asChild>
              <Link to={`/events/${createdEvent.id}`}>
                Event Dashboard
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-10 md:py-14">
      <div className="mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg p-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Events</span>
        </Link>
      </div>

      <Card className="bg-surface border-border p-6 sm:p-8 shadow-xl">
        <CardHeader className="p-0 mb-6">
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="amber">NEW PHOTO SESSION</Badge>
          </div>
          <CardTitle className="text-2xl font-extrabold text-text-primary">
            Create a Private Event
          </CardTitle>
          <CardDescription>
            Configure your event details. Once created, a cryptographically secure 8-character join code will be generated.
          </CardDescription>
        </CardHeader>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" />
            <AlertTitle>Creation Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="event-name-input"
              className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2 font-mono"
            >
              Event Name / Client Title <span className="text-danger">*</span>
            </label>
            <Input
              id="event-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Maya & Arjun Wedding Reception"
              required
              disabled={loading}
              autoFocus
            />
            <p className="text-[11px] text-text-muted mt-1.5">
              Identifies the event for you and your guests.
            </p>
          </div>

          <div>
            <label
              htmlFor="event-date-input"
              className="block text-xs font-bold text-text-primary uppercase tracking-wider mb-2 font-mono"
            >
              Event Date <span className="text-text-muted font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <Input
                id="event-date-input"
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                disabled={loading}
                className="pl-10"
              />
              <Calendar className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <p className="text-[11px] text-text-muted mt-1.5">
              Used to calculate default code validity (30 days from creation or event date + 7 days).
            </p>
          </div>

          <div className="p-4 rounded-xl bg-surface-2 border border-border/80 text-xs text-text-muted leading-relaxed">
            <div className="flex items-center gap-2 text-text-primary font-bold mb-1">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>Structural Privacy Architecture</span>
            </div>
            When you create this event, FaceFind creates a private storage bucket namespace. No photos or face embeddings are accessible to the public internet or unmatched users.
          </div>

          <div className="pt-2 flex items-center gap-3">
            <Button
              type="submit"
              variant="amber"
              size="lg"
              loading={loading}
              className="flex-1"
            >
              Generate Event & Invite Code
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => navigate('/events')}
              disabled={loading}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  )
}
