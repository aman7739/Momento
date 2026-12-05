import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import type { CreateEventResult } from '../types/database'
import {
  Calendar,
  CheckCircle2,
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
import { EventInviteShareCard } from '../components/EventInviteShareCard'
import { saveSessionInviteCode } from '../lib/inviteShare'

export const CreateEvent: React.FC = () => {
  const [name, setName] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [createdEvent, setCreatedEvent] = useState<CreateEventResult | null>(null)
  const { createEvent, loading, error } = useEvent()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return

    const { event, error: createErr } = await createEvent(name.trim(), eventDate || undefined)
    if (!createErr && event) {
      if (event.plain_code) {
        saveSessionInviteCode(event.id, event.plain_code)
      }
      setCreatedEvent(event)
    }
  }

  // One-time QR + Shareable Link + Copy Code reveal view after creation
  if (createdEvent) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12 reveal-up">
        <Card className="bg-surface border-border p-6 sm:p-8">
          <div className="w-11 h-11 rounded-xl bg-surface-2 border border-border text-accent flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-5 h-5" strokeWidth={1.5} />
          </div>

          <h2 className="text-2xl font-medium tracking-tight text-center text-text-primary mb-1.5">
            Event Created Successfully
          </h2>
          <p className="text-sm text-text-secondary text-center mb-2 leading-relaxed">
            &ldquo;{createdEvent.name}&rdquo; is ready. Share the QR code or invite link below with your guests.
          </p>

          <EventInviteShareCard
            eventName={createdEvent.name}
            plainCode={createdEvent.plain_code}
          />

          {/* Security Notice */}
          <Alert variant="warning" className="mb-6">
            <ShieldAlert className="w-5 h-5" />
            <AlertTitle>Save this QR / invite link now</AlertTitle>
            <AlertDescription>
              Under Momento&rsquo;s privacy architecture, our database stores only an irreversible SHA-256 hash of your invite code. Save the link or code before closing this browser session.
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
              <Link to={`/events/${createdEvent.id}`} state={{ plainCode: createdEvent.plain_code }}>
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

      <Card className="bg-surface border-border p-6 sm:p-8 reveal-up">
        <CardHeader className="p-0 mb-6">
          <div className="flex items-center gap-2 mb-1.5">
            <Badge variant="amber">New photo session</Badge>
          </div>
          <CardTitle className="text-2xl font-medium text-text-primary">
            Create a Private Event
          </CardTitle>
          <CardDescription>
            Configure your event details. Once created, a cryptographically secure 8-character join code will be generated.
          </CardDescription>
        </CardHeader>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Creation Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="event-name-input"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Event name / client title <span className="text-danger">*</span>
            </label>
            <Input
              id="event-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Maya & Arjun Wedding Reception"
              required
              disabled={loading}
              autoFocus
            />
            <p className="text-xs text-text-muted mt-1.5">
              Identifies the event for you and your guests.
            </p>
          </div>

          <div>
            <label
              htmlFor="event-date-input"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Event date <span className="text-text-muted font-normal">(optional)</span>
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
              <Calendar className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </div>
            <p className="text-xs text-text-muted mt-1.5">
              Used to calculate default code validity (30 days from creation or event date + 7 days).
            </p>
          </div>

          <div className="p-4 rounded-xl bg-surface-2 border border-border text-xs text-text-secondary leading-relaxed">
            <div className="flex items-center gap-2 text-text-primary font-medium mb-1">
              <Camera className="w-4 h-4 text-accent" strokeWidth={1.5} />
              <span>Private storage isolation</span>
            </div>
            When you create this event, Momento initializes an isolated storage namespace. No photos or face embeddings are accessible to the public internet or unmatched users.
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
