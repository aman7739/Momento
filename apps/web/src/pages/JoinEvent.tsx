import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMembership } from '../hooks/useMembership'
import {
  KeyRound,
  ShieldAlert,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  Images,
  Camera,
  Lock
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'

export const JoinEvent: React.FC = () => {
  const [searchParams] = useSearchParams()
  const initialCode = (searchParams.get('code') || '').trim().toUpperCase().slice(0, 8)
  const [code, setCode] = useState(initialCode)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const { joinEvent, fetchMyMemberships, myMemberships, joining, error } = useMembership()

  useEffect(() => {
    fetchMyMemberships()
  }, [fetchMyMemberships])

  useEffect(() => {
    const paramCode = (searchParams.get('code') || '').trim().toUpperCase().slice(0, 8)
    if (paramCode) {
      setCode(paramCode)
    }
  }, [searchParams])

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault()
    setSuccessMessage(null)
    const clean = code.trim().toUpperCase()
    if (clean.length !== 8) return

    const { result, error: joinErr } = await joinEvent(clean)
    if (!joinErr && result) {
      setSuccessMessage(result.message)
      setCode('')
      fetchMyMemberships()
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 md:py-14 reveal-up">
      {/* Join Card */}
      <Card className="bg-surface border-border p-6 sm:p-8 mb-10">
        <div className="w-11 h-11 rounded-xl bg-surface-2 border border-border text-accent flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-5 h-5" strokeWidth={1.5} />
        </div>

        <h1 className="text-2xl font-medium tracking-tight text-center text-text-primary mb-1.5">
          Join Event Photo Gallery
        </h1>
        <p className="text-sm text-text-secondary text-center max-w-md mx-auto mb-8 leading-relaxed">
          Enter the 8-character pass shared by your photographer or event host.
        </p>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Join Request Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" className="mb-6">
            <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Access Requested</AlertTitle>
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleJoin} className="space-y-4 max-w-md mx-auto">
          <div>
            <label
              htmlFor="join-code-input"
              className="block text-xs font-medium text-text-secondary mb-2 text-center"
            >
              8-Character Invitation Code
            </label>
            <Input
              id="join-code-input"
              type="text"
              maxLength={8}
              autoComplete="off"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="7X9K2P4M"
              className="text-center tracking-[0.25em] font-mono text-2xl font-medium h-14 bg-surface-2 uppercase tabular-figures placeholder:text-text-muted/35"
            />
          </div>

          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={joining}
            disabled={code.trim().length !== 8}
            className="w-full"
          >
            Request to Join Event
            <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
          </Button>
        </form>

        <div className="mt-8 p-4 rounded-xl bg-surface-2 border border-border flex items-start gap-3 text-xs text-text-secondary">
          <ShieldAlert className="w-4 h-4 text-accent shrink-0 mt-0.5" strokeWidth={1.5} />
          <p className="leading-relaxed">
            <strong className="text-text-primary font-medium">Brute-force protection:</strong> Event codes are rate limited to 5 failed attempts per 10 minutes. Once accepted by the host, you can consent and upload selfies to view your matched photos.
          </p>
        </div>
      </Card>

      {/* Joined Events List */}
      <div>
        <h2 className="text-lg font-medium text-text-primary mb-4 flex items-center gap-2 tabular-figures">
          <Camera className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
          Events I Have Joined ({myMemberships.length})
        </h2>

        {myMemberships.length === 0 ? (
          <Card className="p-8 bg-surface border-border text-center text-text-muted text-sm">
            <Lock className="w-5 h-5 mx-auto mb-2 text-text-muted" strokeWidth={1.5} />
            You haven&rsquo;t joined any events yet. Enter an invite code above to get started.
          </Card>
        ) : (
          <div className="space-y-3">
            {myMemberships.map((membership) => (
              <Card
                key={membership.id}
                className="bg-surface border-border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge
                      variant={
                        membership.status === 'active'
                          ? 'success'
                          : membership.status === 'pending'
                          ? 'warning'
                          : 'destructive'
                      }
                    >
                      {membership.status}
                    </Badge>
                    <span className="text-xs font-mono text-text-muted tabular-figures">
                      Joined {new Date(membership.joined_at).toLocaleDateString()}
                    </span>
                  </div>

                  <h3 className="text-base font-medium text-text-primary">
                    {membership.events?.name || `Event #${membership.event_id.substring(0, 8)}…`}
                  </h3>
                  <p className="text-xs sm:text-sm text-text-secondary mt-0.5">
                    {membership.status === 'active'
                      ? 'Access granted by photographer. Ready for selfie enrollment.'
                      : membership.status === 'pending'
                      ? 'Waiting for the event photographer to approve your membership.'
                      : 'Membership revoked.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  {membership.status === 'active' ? (
                    <>
                      <Button variant="outline" size="sm" asChild>
                        <Link to={`/enroll?event_id=${membership.event_id}`}>
                          <Camera className="w-4 h-4 mr-1.5 text-text-secondary" strokeWidth={1.5} />
                          Enroll
                        </Link>
                      </Button>
                      <Button variant="amber" size="sm" asChild>
                        <Link to={`/my-photos?event_id=${membership.event_id}`}>
                          <Images className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                          Photos
                        </Link>
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      <Clock className="w-4 h-4 mr-1.5 text-accent" strokeWidth={1.5} />
                      Pending Approval
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
