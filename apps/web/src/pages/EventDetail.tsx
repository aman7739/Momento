import React, { useEffect, useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import { useMembership } from '../hooks/useMembership'
import {
  ArrowLeft,
  Calendar,
  Camera,
  Users,
  Sparkles,
  ShieldCheck,
  ShieldAlert,
  Upload,
  Clock,
  Check,
  X,
  AlertCircle,
  Lock
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs'
import { fetchReviewQueueCount } from '../lib/moderation'

export const EventDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const { currentEvent, photoStats, loading, error, fetchEvent, fetchPhotoStats } = useEvent()
  const { members, fetchEventMembers, approveMember, rejectMember } = useMembership()
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('members')
  const [reviewCount, setReviewCount] = useState<number>(0)

  useEffect(() => {
    if (id) {
      fetchEvent(id)
      fetchEventMembers(id)
      fetchPhotoStats(id)
      fetchReviewQueueCount(id).then(({ count }) => setReviewCount(count))
    }
  }, [id, fetchEvent, fetchEventMembers, fetchPhotoStats])

  // Real-time photo processing polling when jobs are in pipeline (Day 20)
  useEffect(() => {
    if (!id || !photoStats) return
    const inPipeline = (photoStats.queued || 0) + (photoStats.processing || 0) + (photoStats.uploaded || 0)
    if (inPipeline > 0) {
      const timer = setInterval(() => {
        fetchPhotoStats(id)
      }, 3000)
      return () => clearInterval(timer)
    }
  }, [id, photoStats, fetchPhotoStats])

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

  const activeCount = useMemo(
    () => members.filter((m) => m.status === 'active').length,
    [members]
  )
  const pendingCount = useMemo(
    () => members.filter((m) => m.status === 'pending').length,
    [members]
  )

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-mono text-text-muted">Loading event details…</p>
      </div>
    )
  }

  if (error || !currentEvent) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center">
        <Card className="p-8 bg-surface border-border">
          <AlertCircle className="w-12 h-12 text-danger mx-auto mb-3" />
          <h2 className="text-lg font-bold text-text-primary mb-2">Event Not Found</h2>
          <p className="text-xs text-text-muted mb-6">
            {error || 'Unable to load event details or permission denied.'}
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/events">
              <ArrowLeft className="w-4 h-4 mr-1.5" />
              Back to All Events
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
      {/* Navigation */}
      <div className="mb-6">
        <Link
          to="/events"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-muted hover:text-text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg p-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to My Events</span>
        </Link>
      </div>

      {/* Event Header Banner */}
      <Card className="bg-surface/90 border-border p-6 md:p-8 mb-8 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <Badge
                variant={
                  currentEvent.status === 'active'
                    ? 'success'
                    : currentEvent.status === 'closed'
                    ? 'warning'
                    : 'secondary'
                }
              >
                {currentEvent.status}
              </Badge>

              <span className="text-xs text-text-muted font-mono flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                Created {new Date(currentEvent.created_at).toLocaleDateString()}
              </span>

              {currentEvent.code_expires_at && (
                <span className="text-xs text-text-muted font-mono flex items-center gap-1">
                  Code expires: {new Date(currentEvent.code_expires_at).toLocaleDateString()}
                </span>
              )}
            </div>

            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary mb-2 text-pretty">
              {currentEvent.name}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
              <span className="flex items-center gap-1.5 font-medium">
                <Calendar className="w-4 h-4 text-amber-400" />
                {currentEvent.event_date
                  ? new Date(currentEvent.event_date).toLocaleDateString(undefined, {
                      dateStyle: 'medium'
                    })
                  : 'No event date set'}
              </span>
              <span className="text-border">&bull;</span>
              <span className="font-mono text-[11px] text-text-muted">
                EVENT ID: {currentEvent.id.substring(0, 8)}…
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
            <Button
              variant="outline"
              size="default"
              asChild
              className={`border-border hover:bg-surface-2 ${reviewCount > 0 ? 'border-warning/60 text-warning hover:border-warning' : ''}`}
            >
              <Link to={`/events/${currentEvent.id}/review`}>
                <ShieldAlert className={`w-4 h-4 mr-2 ${reviewCount > 0 ? 'text-warning' : 'text-text-muted'}`} />
                Review Queue
                {reviewCount > 0 && (
                  <Badge variant="warning" className="ml-2 font-mono text-[10px] px-1.5 py-0">
                    {reviewCount}
                  </Badge>
                )}
              </Link>
            </Button>

            <Button variant="amber" size="default" asChild>
              <Link to={`/events/${currentEvent.id}/upload`}>
                <Upload className="w-4 h-4 mr-2" />
                Upload Photos
              </Link>
            </Button>
          </div>
        </div>
      </Card>

      {/* Review Queue Pending Notice Banner */}
      {reviewCount > 0 && (
        <Card className="p-4 mb-8 bg-warning/10 border-warning/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-warning/20 text-warning flex-shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-text-primary">
                {reviewCount} Uncertain {reviewCount === 1 ? 'Match Requires' : 'Matches Require'} Review
              </h4>
              <p className="text-xs text-text-muted mt-0.5">
                The ArcFace engine held low-confidence matches in the review queue. Confirm them to release photos to guests.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="flex-shrink-0 border-warning text-warning hover:bg-warning/10"
          >
            <Link to={`/events/${currentEvent.id}/review`}>
              Open Review Queue ({reviewCount})
            </Link>
          </Button>
        </Card>
      )}

      {/* Metric Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="p-5 bg-surface/80 border-border">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Event Photos</span>
            <Camera className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary tabular-nums">
            {photoStats ? photoStats.total : 0}
          </div>
          <p className="text-[11px] text-text-muted mt-1 truncate">
            {photoStats
              ? `${photoStats.done} indexed • ${photoStats.queued + photoStats.processing + photoStats.uploaded} in pipeline`
              : 'Awaiting uploads'}
          </p>
        </Card>

        <Card className="p-5 bg-surface/80 border-border">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Guest Members</span>
            <Users className="w-4 h-4 text-accent" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary tabular-nums">
            {activeCount}{' '}
            {pendingCount > 0 && (
              <span className="text-sm font-normal text-warning">({pendingCount} pending)</span>
            )}
          </div>
          <p className="text-[11px] text-text-muted mt-1">Approved & pending guests</p>
        </Card>

        <Card className="p-5 bg-surface/80 border-border">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Matching Protocol</span>
            <Sparkles className="w-4 h-4 text-success" />
          </div>
          <div className="text-2xl font-bold font-mono text-success tabular-nums">
            512-D
          </div>
          <p className="text-[11px] text-text-muted mt-1">Cosine vector similarity</p>
        </Card>

        <Card className="p-5 bg-surface/80 border-border">
          <div className="flex items-center justify-between text-xs text-text-muted mb-2 font-medium">
            <span>Retention Period</span>
            <Lock className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-text-primary tabular-nums">
            90 Days
          </div>
          <p className="text-[11px] text-text-muted mt-1">Auto-purge on expiry</p>
        </Card>
      </div>

      {/* Tabbed Management Console */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="mb-6">
          <TabsTrigger value="members">
            <Users className="w-3.5 h-3.5 mr-1.5" />
            Guest Access ({members.length})
          </TabsTrigger>
          <TabsTrigger value="photos">
            <Upload className="w-3.5 h-3.5 mr-1.5" />
            Photo Pipeline
          </TabsTrigger>
          <TabsTrigger value="privacy">
            <ShieldCheck className="w-3.5 h-3.5 mr-1.5" />
            Privacy & Governance
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Guest Members Table */}
        <TabsContent value="members">
          <Card className="bg-surface border-border overflow-hidden">
            <div className="p-6 border-b border-border/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <Users className="w-4 h-4 text-accent" />
                  Guest Member Directory
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Review and grant access to guests who joined with this event&rsquo;s invitation code.
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-1 rounded-md bg-success/15 border border-success/30 text-success">
                  {activeCount} Active
                </span>
                {pendingCount > 0 && (
                  <span className="px-2.5 py-1 rounded-md bg-warning/15 border border-warning/30 text-warning animate-pulse">
                    {pendingCount} Pending Review
                  </span>
                )}
              </div>
            </div>

            {members.length === 0 ? (
              <div className="py-16 text-center text-text-muted text-xs">
                <Users className="w-8 h-8 text-text-muted/60 mx-auto mb-2" />
                <p className="font-semibold text-text-primary">No guests have requested to join yet</p>
                <p className="text-[11px] text-text-muted mt-1 max-w-sm mx-auto">
                  Share your event join code with guests. When they submit the code, their requests will appear here for verification.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-text-muted font-mono uppercase text-[10px] tracking-wider border-b border-border">
                    <tr>
                      <th className="py-3 px-6">Guest Profile</th>
                      <th className="py-3 px-6">Joined Timestamp</th>
                      <th className="py-3 px-6">Access Status</th>
                      <th className="py-3 px-6 text-right">Moderation Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {members.map((member) => (
                      <tr key={member.id} className="hover:bg-surface-2/40 transition-colors">
                        <td className="py-4 px-6 font-medium text-text-primary">
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-full bg-accent/20 border border-accent/30 flex items-center justify-center text-accent text-xs font-bold font-mono">
                              {(member.profiles?.display_name || 'G')[0]?.toUpperCase()}
                            </div>
                            <div>
                              <div className="font-bold">
                                {member.profiles?.display_name || 'Guest User'}
                              </div>
                              <div className="text-[10px] font-mono text-text-muted">
                                ID: {member.user_id.substring(0, 8)}…
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-4 px-6 font-mono text-text-muted">
                          {new Date(member.joined_at).toLocaleString(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                          })}
                        </td>

                        <td className="py-4 px-6">
                          <Badge
                            variant={
                              member.status === 'active'
                                ? 'success'
                                : member.status === 'pending'
                                ? 'warning'
                                : 'destructive'
                            }
                          >
                            {member.status}
                          </Badge>
                        </td>

                        <td className="py-4 px-6 text-right">
                          {member.status === 'pending' ? (
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                size="sm"
                                variant="default"
                                disabled={actionLoading === member.id}
                                onClick={() => handleApprove(member.id)}
                                className="h-8 text-xs bg-success hover:bg-emerald-600 text-white"
                              >
                                <Check className="w-3.5 h-3.5 mr-1" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={actionLoading === member.id}
                                onClick={() => handleReject(member.id)}
                                className="h-8 text-xs text-danger hover:bg-danger/10"
                              >
                                <X className="w-3.5 h-3.5 mr-1" />
                                Reject
                              </Button>
                            </div>
                          ) : member.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionLoading === member.id}
                              onClick={() => handleReject(member.id)}
                              className="h-8 text-xs text-text-muted hover:text-danger"
                            >
                              Revoke Access
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={actionLoading === member.id}
                              onClick={() => handleApprove(member.id)}
                              className="h-8 text-xs text-text-muted hover:text-success"
                            >
                              Re-Approve
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </TabsContent>

        {/* Tab 2: Photo Pipeline */}
        <TabsContent value="photos">
          <Card className="bg-surface border-border p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-6 border-b border-border/80">
              <div>
                <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                  <Camera className="w-4 h-4 text-amber-400" />
                  Bulk Photo Pipeline
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  High-speed upload queue with browser SHA-256 deduplication and 4-concurrency cap.
                </p>
              </div>

              <Button variant="amber" size="default" asChild>
                <Link to={`/events/${currentEvent.id}/upload`}>
                  <Upload className="w-4 h-4 mr-2" />
                  Open Upload Station
                </Link>
              </Button>
            </div>

            {/* Status Breakdown Grid (Day 12) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-text-muted uppercase tracking-wider block mb-1">
                  Total Photos
                </span>
                <span className="text-xl font-bold font-mono text-text-primary tabular-nums">
                  {photoStats?.total ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">In gallery</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-text-muted uppercase tracking-wider block mb-1">
                  Uploaded
                </span>
                <span className="text-xl font-bold font-mono text-text-muted tabular-nums">
                  {photoStats?.uploaded ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">Awaiting queue</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-amber-400 uppercase tracking-wider block mb-1">
                  Queued
                </span>
                <span className="text-xl font-bold font-mono text-amber-400 tabular-nums">
                  {photoStats?.queued ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">In detect queue</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-accent uppercase tracking-wider block mb-1">
                  Processing
                </span>
                <span className="text-xl font-bold font-mono text-accent tabular-nums">
                  {photoStats?.processing ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">Detecting faces</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-success uppercase tracking-wider block mb-1">
                  Indexed
                </span>
                <span className="text-xl font-bold font-mono text-success tabular-nums">
                  {photoStats?.done ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">512-D vectors</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-[10px] font-mono text-danger uppercase tracking-wider block mb-1">
                  Failed
                </span>
                <span className="text-xl font-bold font-mono text-danger tabular-nums">
                  {photoStats?.failed ?? 0}
                </span>
                <span className="text-[10px] text-text-muted block mt-0.5">Unprocessable</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-4 rounded-xl bg-surface-2 border border-border">
                <span className="text-[11px] font-mono text-text-muted block mb-1">STORAGE BUCKET</span>
                <span className="text-sm font-bold font-mono text-text-primary">originals/{currentEvent.id}/</span>
                <p className="text-[11px] text-text-muted mt-1">Private, signed PUT URLs only</p>
              </div>

              <div className="p-4 rounded-xl bg-surface-2 border border-border">
                <span className="text-[11px] font-mono text-text-muted block mb-1">DEDUPLICATION</span>
                <span className="text-sm font-bold font-mono text-amber-400">SHA-256 Web Crypto</span>
                <p className="text-[11px] text-text-muted mt-1">Automatic duplicate skipping</p>
              </div>

              <div className="p-4 rounded-xl bg-surface-2 border border-border">
                <span className="text-[11px] font-mono text-text-muted block mb-1">PERFORMANCE CAP</span>
                <span className="text-sm font-bold font-mono text-accent">Max 4 Concurrent</span>
                <p className="text-[11px] text-text-muted mt-1">Enforced per C-PERF-01</p>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 3: Privacy & Governance */}
        <TabsContent value="privacy">
          <Card className="bg-surface border-border p-6 space-y-4">
            <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-success" />
              Privacy & Consent Controls (DPDP Compliant)
            </h3>
            <p className="text-xs text-text-muted leading-relaxed">
              FaceFind enforces structural privacy: face embeddings and originals are decoupled from public access. Guests cannot access other guests&rsquo; photos, and consent can be withdrawn at any time.
            </p>

            <div className="p-4 rounded-xl bg-surface-2 border border-border/80 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Database Row Level Security:</span>
                <Badge variant="success">ACTIVE</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Storage Bucket Access:</span>
                <Badge variant="secondary">PRIVATE (SIGNED ONLY)</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Signed URL Maximum Expiry:</span>
                <span className="font-mono text-amber-400">10m upload / 15m download</span>
              </div>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
