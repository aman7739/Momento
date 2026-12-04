import React, { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useMembership } from '../hooks/useMembership'
import {
  KeyRound,
  ShieldAlert,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sparkles,
  Camera,
  Lock
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'

export const JoinEvent: React.FC = () => {
  const { profile } = useAuth()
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
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
      {/* Join Card */}
      <Card className="bg-surface border-border shadow-2xl p-6 sm:p-8 mb-10">
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-6 h-6" />
        </div>

        <h1 className="text-2xl font-extrabold tracking-tight text-center text-text-primary mb-1">
          Join Event Photo Gallery
        </h1>
        <p className="text-xs sm:text-sm text-text-muted text-center max-w-sm mx-auto mb-8 leading-relaxed">
          Welcome, {profile?.display_name || 'Guest'}. Enter the 8-character code shared by your photographer or event host.
        </p>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" />
            <AlertTitle>Join Request Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {successMessage && (
          <Alert variant="success" className="mb-6">
            <CheckCircle2 className="w-4 h-4" />
            <AlertTitle>Access Requested</AlertTitle>
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleJoin} className="space-y-4 max-w-md mx-auto">
          <div>
            <label
              htmlFor="join-code-input"
              className="block text-xs font-bold text-text-muted uppercase tracking-wider mb-2 text-center font-mono"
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
              placeholder="e.g. 7X9K2P4M"
              className="text-center tracking-[0.25em] font-mono text-2xl font-bold h-14 bg-surface-2 uppercase placeholder:text-text-muted/30"
            />
          </div>

          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={joining}
            disabled={code.trim().length !== 8}
            className="w-full text-sm font-bold"
          >
            Request to Join Event
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </form>

        <div className="mt-8 p-4 rounded-xl bg-surface-2 border border-border/80 flex items-start gap-3 text-xs text-text-muted">
          <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-text-primary">Brute-force protection:</strong> Event codes are protected by rate limiting (max 5 failed attempts per 10 minutes). Once accepted by the host, you can consent and upload selfies to unlock your photos.
          </p>
        </div>
      </Card>

      {/* Events I Have Joined Section */}
      <div>
        <h2 className="text-lg font-bold text-text-primary mb-4 flex items-center gap-2">
          <Camera className="w-4 h-4 text-accent" />
          Events I Have Joined ({myMemberships.length})
        </h2>

        {myMemberships.length === 0 ? (
          <Card className="p-8 bg-surface/60 border-border text-center text-text-muted text-xs">
            <Lock className="w-6 h-6 mx-auto mb-2 opacity-50" />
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
                  <div className="flex items-center gap-2 mb-1">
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
                    <span className="text-[11px] font-mono text-text-muted">
                      Joined {new Date(membership.joined_at).toLocaleDateString()}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-text-primary">
                    {membership.events?.name || `Event #${membership.event_id.substring(0, 8)}…`}
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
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
                          <Camera className="w-3.5 h-3.5 mr-1 text-accent" />
                          Enroll
                        </Link>
                      </Button>
                      <Button variant="amber" size="sm" asChild>
                        <Link to={`/my-photos?event_id=${membership.event_id}`}>
                          <Sparkles className="w-3.5 h-3.5 mr-1" />
                          Photos
                        </Link>
                      </Button>
                    </>
                  ) : (
                    <Button variant="outline" size="sm" disabled>
                      <Clock className="w-3.5 h-3.5 mr-1 text-warning" />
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
