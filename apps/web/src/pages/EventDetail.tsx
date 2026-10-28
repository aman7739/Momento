import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import { useMembership } from '../hooks/useMembership'
import {
  ArrowLeft,
  Calendar,
  Camera,
  Users,
  Sparkles,
  ShieldAlert,
  Upload,
  Clock,
  Check,
  X,
  UserCheck,
  UserX
} from 'lucide-react'

export function EventDetail() {
  const { id } = useParams<{ id: string }>()
  const { currentEvent, loading, error, fetchEvent } = useEvent()
  const { members, fetchEventMembers, approveMember, rejectMember } = useMembership()
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  useEffect(() => {
    if (id) {
      fetchEvent(id)
      fetchEventMembers(id)
    }
  }, [id, fetchEvent, fetchEventMembers])

  const handleApprove = async (memberId: string) => {
    setActionLoading(memberId)
    await approveMember(memberId)
    setActionLoading(null)
  }

  const handleReject = async (memberId: string) => {
    setActionLoading(memberId)
    await rejectMember(memberId)
    setActionLoading(null)
  }

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono text-text-muted">Loading event details...</p>
      </div>
    )
  }

  if (error || !currentEvent) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <div className="p-8 rounded-2xl bg-surface border border-border">
          <p className="text-danger mb-4">{error || 'Event not found'}</p>
          <Link
            to="/events"
            className="inline-flex items-center gap-2 text-xs font-semibold text-accent hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to All Events
          </Link>
        </div>
      </div>
    )
  }

  const activeCount = members.filter((m) => m.status === 'active').length
  const pendingCount = members.filter((m) => m.status === 'pending').length

  return (
    <div className="max-w-6xl mx-auto px-4 py-10">
      {/* Navigation */}
      <div className="mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text-primary transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Events</span>
        </Link>
      </div>

      {/* Header */}
      <div className="bg-surface border border-border rounded-2xl p-6 md:p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-semibold border ${
                  currentEvent.status === 'active'
                    ? 'bg-success/15 border-success/30 text-success'
                    : 'bg-warning/15 border-warning/30 text-warning'
                }`}
              >
                {currentEvent.status}
              </span>

              <span className="text-xs text-text-muted font-mono flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Created {new Date(currentEvent.created_at).toLocaleDateString()}
              </span>
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary mb-2">
              {currentEvent.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                {currentEvent.event_date
                  ? new Date(currentEvent.event_date).toLocaleDateString(undefined, {
                      dateStyle: 'medium'
                    })
                  : 'No event date set'}
              </span>

              {currentEvent.code_expires_at && (
                <span className="flex items-center gap-1.5 font-mono">
                  Code expires: {new Date(currentEvent.code_expires_at).toLocaleDateString()}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto">
            <Link
              to={`/events/${currentEvent.id}/upload`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-accent hover:bg-accent-hover text-white text-sm font-semibold transition-colors shadow-sm"
            >
              <Upload className="w-4 h-4" />
              Upload Photos
            </Link>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Event Photos</span>
            <Camera className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Week 2 photo upload</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Members</span>
            <Users className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">
            {activeCount}{' '}
            {pendingCount > 0 && (
              <span className="text-sm font-normal text-warning">({pendingCount} pending)</span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-1">Approved & pending guests</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Matched Faces</span>
            <Sparkles className="w-4 h-4 text-success" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Dual threshold &ge; 0.65</p>
        </div>

        <div className="p-5 rounded-2xl bg-surface border border-border">
          <div className="flex items-center justify-between text-text-muted mb-2">
            <span className="text-xs font-medium uppercase tracking-wider">Review Queue</span>
            <ShieldAlert className="w-4 h-4 text-warning" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary">0</div>
          <p className="text-[11px] text-text-muted mt-1">Similarity 0.50 - 0.64</p>
        </div>
      </div>

      {/* Member Management Section */}
      <div className="bg-surface border border-border rounded-2xl p-6 md:p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-bold text-text-primary">Guest Memberships</h2>
            <p className="text-xs text-text-muted mt-0.5">
              Review and approve guest requests to discover their photos
            </p>
          </div>
          <div className="text-xs font-mono text-text-muted">
            Total Requests: {members.length}
          </div>
        </div>

        {members.length === 0 ? (
          <div className="p-8 rounded-xl bg-surface-2/40 border border-border border-dashed text-center text-xs text-text-muted">
            No guest join requests yet. Share the 8-character invitation code with guests to let them join.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-text-muted uppercase tracking-wider font-mono">
                  <th className="pb-3 font-semibold">Guest</th>
                  <th className="pb-3 font-semibold">Status</th>
                  <th className="pb-3 font-semibold">Requested At</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {members.map((member) => (
                  <tr key={member.id} className="hover:bg-surface-2/40 transition-colors">
                    <td className="py-4">
                      <div className="font-medium text-text-primary">
                        {member.profiles?.display_name || 'Guest User'}
                      </div>
                      <div className="text-xs font-mono text-text-muted">
                        ID: {member.user_id.slice(0, 8)}...
                      </div>
                    </td>

                    <td className="py-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase font-semibold border ${
                          member.status === 'active'
                            ? 'bg-success/15 border-success/30 text-success'
                            : member.status === 'pending'
                            ? 'bg-warning/15 border-warning/30 text-warning'
                            : 'bg-danger/15 border-danger/30 text-danger'
                        }`}
                      >
                        {member.status}
                      </span>
                    </td>

                    <td className="py-4 text-xs font-mono text-text-muted">
                      {new Date(member.joined_at).toLocaleDateString()}
                    </td>

                    <td className="py-4 text-right">
                      {member.status === 'pending' ? (
                        <div className="inline-flex items-center gap-2">
                          <button
                            disabled={actionLoading === member.id}
                            onClick={() => handleApprove(member.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-success/15 hover:bg-success/25 border border-success/30 text-success text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Approve</span>
                          </button>
                          <button
                            disabled={actionLoading === member.id}
                            onClick={() => handleReject(member.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-danger/15 hover:bg-danger/25 border border-danger/30 text-danger text-xs font-semibold transition-colors disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      ) : member.status === 'active' ? (
                        <span className="inline-flex items-center gap-1 text-xs text-success font-medium">
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Approved</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs text-danger font-medium">
                          <UserX className="w-3.5 h-3.5" />
                          <span>Revoked</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
