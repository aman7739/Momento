import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useMembership } from '../hooks/useMembership'
import {
  KeyRound,
  ShieldAlert,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Clock,
  Sparkles
} from 'lucide-react'

export function JoinEvent() {
  const { profile } = useAuth()
  const [code, setCode] = useState('')
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const { joinEvent, fetchMyMemberships, myMemberships, loading, error } = useMembership()

  useEffect(() => {
    fetchMyMemberships()
  }, [fetchMyMemberships])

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
    <div className="max-w-3xl mx-auto px-4 py-12">
      <div className="bg-surface border border-border rounded-2xl p-8 shadow-2xl mb-10">
        <div className="w-12 h-12 rounded-xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-6 h-6" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-center text-text-primary mb-2">
          Join Event Photo Gallery
        </h1>
        <p className="text-sm text-text-muted text-center max-w-sm mx-auto mb-8">
          Welcome {profile?.display_name || 'Guest'}. Enter the 8-character invitation code given to you by the photographer.
        </p>

        {error && (
          <div className="mb-6 p-4 rounded-xl bg-danger/10 border border-danger/20 text-danger text-sm flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-6 p-4 rounded-xl bg-success/10 border border-success/20 text-success text-sm flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <form onSubmit={handleJoin} className="space-y-4 max-w-md mx-auto">
          <div>
            <label className="block text-xs font-medium text-text-muted uppercase tracking-wider mb-2 text-center">
              Enter 8-Character Join Code
            </label>
            <input
              type="text"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. 7X9K2P4M"
              className="w-full text-center tracking-[0.25em] font-mono text-2xl py-3 px-4 rounded-xl bg-surface-2 border border-border text-text-primary placeholder:text-text-muted/30 uppercase focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={loading || code.trim().length !== 8}
            className="w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-40"
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <span>Request to Join Event</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="mt-8 p-4 rounded-xl bg-surface-2/60 border border-border flex items-start gap-3 text-xs text-text-muted">
          <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <span className="font-semibold text-text-primary">Zero-Leakage Privacy:</span> Your join request is protected against brute-force attacks (maximum 5 wrong attempts per 10 minutes). Once the photographer approves your request, you will consent and upload selfies to receive only photos containing you.
          </p>
        </div>
      </div>

      {/* Guest's Events */}
      <div>
        <h2 className="text-lg font-bold tracking-tight text-text-primary mb-4 flex items-center gap-2">
          <span>My Event Memberships</span>
          <span className="text-xs px-2 py-0.5 rounded-full bg-surface-2 text-text-muted border border-border">
            {myMemberships.length}
          </span>
        </h2>

        {myMemberships.length === 0 ? (
          <div className="p-8 rounded-2xl bg-surface border border-border text-center text-xs text-text-muted">
            You haven't requested to join any events yet.
          </div>
        ) : (
          <div className="space-y-3">
            {myMemberships.map((membership: any) => (
              <div
                key={membership.id}
                className="p-5 rounded-2xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono uppercase font-semibold border ${
                        membership.status === 'active'
                          ? 'bg-success/15 border-success/30 text-success'
                          : membership.status === 'pending'
                          ? 'bg-warning/15 border-warning/30 text-warning'
                          : 'bg-danger/15 border-danger/30 text-danger'
                      }`}
                    >
                      {membership.status}
                    </span>
                    <span className="text-xs text-text-muted font-mono flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Joined {new Date(membership.joined_at).toLocaleDateString()}
                    </span>
                  </div>

                  <h3 className="text-base font-semibold text-text-primary">
                    {membership.events?.name || 'Private Event'}
                  </h3>
                </div>

                <div>
                  {membership.status === 'active' ? (
                    <Link
                      to="/my-photos"
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-accent text-white text-xs font-semibold hover:bg-accent-hover transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      View My Photos
                    </Link>
                  ) : membership.status === 'pending' ? (
                    <span className="text-xs font-mono text-warning bg-warning/10 px-3 py-1 rounded-lg border border-warning/20">
                      Pending Approval
                    </span>
                  ) : (
                    <span className="text-xs font-mono text-danger bg-danger/10 px-3 py-1 rounded-lg border border-danger/20">
                      Access Revoked
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
