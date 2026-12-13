import React, { useEffect, useState, useMemo } from 'react'
import { useParams, Link, useLocation } from 'react-router-dom'
import { useEvent } from '../hooks/useEvent'
import { useMembership } from '../hooks/useMembership'
import {
  ArrowLeft,
  Calendar,
  Camera,
  Users,
  Aperture,
  ShieldCheck,
  ShieldAlert,
  Upload,
  Clock,
  Check,
  X,
  AlertCircle,
  Lock,
  Archive,
  RotateCcw,
  Trash2,
  AlertTriangle,
  FileText
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '../components/ui/dialog'
import { fetchReviewQueueCount } from '../lib/moderation'
import { fetchEventDriveImports } from '../lib/drive'
import type { DriveImportRecord } from '../types/database'
import { AuditLogViewer } from '../components/AuditLogViewer'
import { ExpiryNoticeBanner } from '../components/ExpiryNoticeBanner'
import { EventInviteShareCard } from '../components/EventInviteShareCard'
import { WorkerWakeNotice } from '../components/WorkerWakeNotice'
import { getSessionInviteCode } from '../lib/inviteShare'
import { useQueuedWakeNotice } from '../hooks/useQueuedWakeNotice'

export const EventDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const sessionInviteCode = useMemo(() => {
    const stateCode = (location.state as { plainCode?: string } | null)?.plainCode
    if (stateCode) return stateCode
    return id ? getSessionInviteCode(id) : null
  }, [id, location.state])
  const {
    currentEvent,
    photoStats,
    loading,
    error,
    fetchEvent,
    fetchPhotoStats,
    closeEvent,
    reopenEvent,
    archiveEvent
  } = useEvent()
  const { members, fetchEventMembers, approveMember, rejectMember } = useMembership()
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('members')
  const [reviewCount, setReviewCount] = useState<number>(0)
  const [driveImports, setDriveImports] = useState<DriveImportRecord[]>([])

  // Event Lifecycle Dialog States (Day 31)
  const [closeDialogOpen, setCloseDialogOpen] = useState(false)
  const [reopenDialogOpen, setReopenDialogOpen] = useState(false)
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false)
  const [lifecycleLoading, setLifecycleLoading] = useState(false)
  const [lifecycleFeedback, setLifecycleFeedback] = useState<{
    type: 'success' | 'error'
    message: string
  } | null>(null)

  useEffect(() => {
    if (id) {
      fetchEvent(id)
      fetchEventMembers(id)
      fetchPhotoStats(id)
      fetchReviewQueueCount(id).then(({ count }) => setReviewCount(count))
      fetchEventDriveImports(id).then(({ imports }) => setDriveImports(imports))
    }
  }, [id, fetchEvent, fetchEventMembers, fetchPhotoStats])

  const hasActiveDriveImport = useMemo(
    () => driveImports.some((imp) => imp.status === 'queued' || imp.status === 'running'),
    [driveImports]
  )

  // Real-time photo processing polling when jobs are in pipeline (Day 20)
  useEffect(() => {
    if (!id) return
    const inPipeline =
      (photoStats?.queued || 0) + (photoStats?.processing || 0) + (photoStats?.uploaded || 0)
    if (inPipeline > 0 || hasActiveDriveImport) {
      const timer = setInterval(() => {
        fetchPhotoStats(id)
        fetchEventDriveImports(id).then(({ imports }) => setDriveImports(imports))
      }, 3000)
      return () => clearInterval(timer)
    }
  }, [id, photoStats, hasActiveDriveImport, fetchPhotoStats])

  const isWaitingForWorker =
    ((photoStats?.queued ?? 0) > 0 && (photoStats?.processing ?? 0) === 0) ||
    (driveImports.some((imp) => imp.status === 'queued') &&
      !driveImports.some((imp) => imp.status === 'running'))
  const showWorkerWakeNotice = useQueuedWakeNotice(isWaitingForWorker)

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

  const handleCloseConfirm = async () => {
    if (!currentEvent) return
    setLifecycleLoading(true)
    setLifecycleFeedback(null)
    const success = await closeEvent(currentEvent.id)
    setLifecycleLoading(false)
    if (success) {
      setCloseDialogOpen(false)
      setLifecycleFeedback({
        type: 'success',
        message: 'Event has been closed. Guest joins and new uploads are disabled.'
      })
      if (id) fetchEvent(id)
    } else {
      setLifecycleFeedback({
        type: 'error',
        message: 'Failed to close event. Please check permissions.'
      })
    }
  }

  const handleReopenConfirm = async () => {
    if (!currentEvent) return
    setLifecycleLoading(true)
    setLifecycleFeedback(null)
    const success = await reopenEvent(currentEvent.id)
    setLifecycleLoading(false)
    if (success) {
      setReopenDialogOpen(false)
      setLifecycleFeedback({
        type: 'success',
        message: 'Event has been reopened. Guest access and photo uploads are active.'
      })
      if (id) fetchEvent(id)
    } else {
      setLifecycleFeedback({
        type: 'error',
        message: 'Failed to reopen event. Please check permissions.'
      })
    }
  }

  const handleArchiveConfirm = async () => {
    if (!currentEvent) return
    setLifecycleLoading(true)
    setLifecycleFeedback(null)
    const success = await archiveEvent(currentEvent.id)
    setLifecycleLoading(false)
    if (success) {
      setArchiveDialogOpen(false)
      setLifecycleFeedback({
        type: 'success',
        message: 'Event archived. Storage cleanup and database purge job enqueued.'
      })
      if (id) {
        fetchEvent(id)
        fetchPhotoStats(id)
      }
    } else {
      setLifecycleFeedback({
        type: 'error',
        message: 'Failed to archive event. Please check permissions.'
      })
    }
  }

  const activeCount = useMemo(
    () => members.filter((m) => m.status === 'active').length,
    [members]
  )
  const pendingCount = useMemo(
    () => members.filter((m) => m.status === 'pending').length,
    [members]
  )

  const expiryNotice = useMemo(() => {
    if (!currentEvent || !currentEvent.expires_at || currentEvent.status === 'archived') return null
    const expiresAt = new Date(currentEvent.expires_at).getTime()
    const now = Date.now()
    const diffMs = expiresAt - now
    const daysRemaining = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)))
    const hoursRemaining = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60)))
    if (daysRemaining <= 7) {
      return {
        event_id: currentEvent.id,
        event_name: currentEvent.name,
        status: currentEvent.status,
        user_role: 'owner' as const,
        expires_at: currentEvent.expires_at,
        retention_days: currentEvent.retention_days || 90,
        days_remaining: daysRemaining,
        hours_remaining: hoursRemaining,
        is_expired: diffMs <= 0
      }
    }
    return null
  }, [currentEvent])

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

            <h1 className="text-2xl md:text-3xl font-medium tracking-tight text-text-primary mb-2 text-pretty">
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
            {currentEvent.status !== 'archived' && (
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
            )}

            {currentEvent.status === 'active' && (
              <>
                <Button variant="amber" size="default" asChild>
                  <Link to={`/events/${currentEvent.id}/upload`}>
                    <Upload className="w-4 h-4 mr-2" />
                    Upload Photos
                  </Link>
                </Button>

                <Button
                  variant="outline"
                  size="default"
                  onClick={() => setCloseDialogOpen(true)}
                  className="border-border hover:bg-surface-2 text-text-muted hover:text-text-primary"
                >
                  <Lock className="w-4 h-4 mr-2" />
                  Close Event
                </Button>
              </>
            )}

            {currentEvent.status === 'closed' && (
              <>
                <Button
                  variant="outline"
                  size="default"
                  onClick={() => setReopenDialogOpen(true)}
                  className="border-success/50 text-success hover:bg-success/10"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Reopen Event
                </Button>

                <Button
                  variant="destructive"
                  size="default"
                  onClick={() => setArchiveDialogOpen(true)}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Archive &amp; Purge
                </Button>
              </>
            )}

            {currentEvent.status === 'archived' && (
              <Badge variant="secondary" className="px-3 py-1.5 font-mono text-xs flex items-center gap-1.5">
                <Archive className="w-3.5 h-3.5" />
                Archived &amp; Purged
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {/* Lifecycle Toast Feedback */}
      {lifecycleFeedback && (
        <div
          className={`p-4 mb-6 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            lifecycleFeedback.type === 'success'
              ? 'bg-success/10 border-success/30 text-success'
              : 'bg-danger/10 border-danger/30 text-danger'
          }`}
        >
          <div className="flex items-center gap-2">
            {lifecycleFeedback.type === 'success' ? (
              <Check className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{lifecycleFeedback.message}</span>
          </div>
          <button
            onClick={() => setLifecycleFeedback(null)}
            className="text-text-muted hover:text-text-primary p-1 focus:outline-none"
            aria-label="Dismiss message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Archived Status Warning Banner */}
      {currentEvent.status === 'archived' && (
        <Card className="p-4 mb-8 bg-surface-2 border-border flex items-start gap-3">
          <div className="p-2 rounded-lg bg-surface text-text-muted flex-shrink-0">
            <Archive className="w-5 h-5 text-amber-400" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-text-primary">
              Event Archived &amp; Data Purged
            </h4>
            <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
              This event is archived. All photo files (originals, thumbnails, selfies) and biometric face vectors have been cascade-purged per C-PRIV-03 and 90-day retention policies. Event audit logs remain preserved for compliance.
            </p>
          </div>
        </Card>
      )}

      {/* Closed Status Notice Banner */}
      {currentEvent.status === 'closed' && (
        <Card className="p-4 mb-8 bg-warning/10 border-warning/30 flex items-start gap-3">
          <div className="p-2 rounded-lg bg-warning/20 text-warning flex-shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-text-primary">
              Event Closed
            </h4>
            <p className="text-xs text-text-muted mt-0.5 leading-relaxed">
              Guest enrollment and photo uploads are currently disabled. Existing approved guests can still view and download their matched photos. Reopen this event at any time to resume uploads.
            </p>
          </div>
        </Card>
      )}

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

      {/* Expiry Warning Notice (Day 32) */}
      {expiryNotice && <ExpiryNoticeBanner notice={expiryNotice} />}

      {/* Session Invite QR & Share Links (shown when created in this browser session) */}
      {currentEvent.status === 'active' && sessionInviteCode && (
        <div className="mb-8">
          <EventInviteShareCard
            eventName={currentEvent.name}
            plainCode={sessionInviteCode}
            compact
          />
        </div>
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

        <Card className="p-5 bg-surface border-border">
          <div className="flex items-center justify-between text-xs text-text-secondary mb-2">
            <span>Matching Protocol</span>
            <Aperture className="w-4 h-4 text-success" strokeWidth={1.5} />
          </div>
          <div className="text-2xl font-medium font-mono text-success tabular-nums">
            512-D
          </div>
          <p className="text-xs text-text-muted mt-1">Cosine vector similarity</p>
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
          <TabsTrigger value="audit">
            <FileText className="w-3.5 h-3.5 mr-1.5" />
            Audit Trail &amp; Compliance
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
                <span className="px-2.5 py-1 rounded-md bg-success/10 border border-success/25 text-success tabular-figures">
                  {activeCount} Active
                </span>
                {pendingCount > 0 && (
                  <span className="px-2.5 py-1 rounded-md bg-warning/10 border border-warning/25 text-warning tabular-figures">
                    {pendingCount} Pending Review
                  </span>
                )}
              </div>
            </div>

            {members.length === 0 ? (
              <div className="py-16 text-center text-text-muted text-xs">
                <Users className="w-6 h-6 text-text-muted mx-auto mb-2" strokeWidth={1.5} />
                <p className="font-medium text-text-primary text-sm">No guests have requested to join yet</p>
                <p className="text-xs text-text-secondary mt-1 max-w-sm mx-auto">
                  Share your event join code with guests. When they submit the code, their requests will appear here for verification.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-2 text-text-secondary font-medium border-b border-border">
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
                  High-speed file upload queue or zero-storage Google Drive folder linking with SHA-256 deduplication.
                </p>
              </div>

              <Button variant="amber" size="default" asChild>
                <Link to={`/events/${currentEvent.id}/upload`}>
                  <Upload className="w-4 h-4 mr-2" />
                  Open Upload Station
                </Link>
              </Button>
            </div>

            {showWorkerWakeNotice && (
              <WorkerWakeNotice
                className="mb-4"
                message="Waking up (~1–2 min) — your ML worker is booting on demand and queued photos will begin processing automatically."
              />
            )}

            {/* Status Breakdown Grid (Day 12) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-text-secondary block mb-1">
                  Total Photos
                </span>
                <span className="text-xl font-medium font-mono text-text-primary tabular-figures">
                  {photoStats?.total ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">In gallery</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-text-secondary block mb-1">
                  Uploaded
                </span>
                <span className="text-xl font-medium font-mono text-text-secondary tabular-figures">
                  {photoStats?.uploaded ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">Awaiting queue</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-accent block mb-1">
                  Queued
                </span>
                <span className="text-xl font-medium font-mono text-accent tabular-figures">
                  {photoStats?.queued ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">In detect queue</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-accent block mb-1">
                  Processing
                </span>
                <span className="text-xl font-medium font-mono text-accent tabular-figures">
                  {photoStats?.processing ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">Detecting faces</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-success block mb-1">
                  Indexed
                </span>
                <span className="text-xl font-medium font-mono text-success tabular-figures">
                  {photoStats?.done ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">512-D vectors</span>
              </div>

              <div className="p-3.5 rounded-xl bg-surface-2 border border-border">
                <span className="text-xs text-danger block mb-1">
                  Failed
                </span>
                <span className="text-xl font-medium font-mono text-danger tabular-figures">
                  {photoStats?.failed ?? 0}
                </span>
                <span className="text-xs text-text-muted block mt-0.5">Unprocessable</span>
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

            {driveImports.length > 0 && (
              <div className="mt-4 p-4 rounded-xl bg-surface-2 border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-mono text-[11px] text-text-muted uppercase block">
                    Google Drive Folder Sync
                  </span>
                  <span className="text-text-primary font-medium">
                    Latest import ({driveImports[0]?.status.toUpperCase()}):{' '}
                    {driveImports[0]?.processed_count ?? 0} processed &middot;{' '}
                    {driveImports[0]?.already_imported_count ?? 0} already imported &middot;{' '}
                    {(driveImports[0]?.unsupported_format_count ?? 0) + (driveImports[0]?.oversized_count ?? 0)} skipped
                  </span>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to={`/events/${currentEvent.id}/upload`}>Manage Drive Sync</Link>
                </Button>
              </div>
            )}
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
              Momento enforces structural privacy: face embeddings and originals are decoupled from public access. Guests cannot access other guests&rsquo; photos, and consent can be withdrawn at any time.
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
              <div className="flex items-center justify-between pt-1 border-t border-border/40">
                <span className="text-text-muted">Event Lifecycle State:</span>
                <Badge
                  variant={
                    currentEvent.status === 'active'
                      ? 'success'
                      : currentEvent.status === 'closed'
                      ? 'warning'
                      : 'secondary'
                  }
                >
                  {currentEvent.status.toUpperCase()}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Retention Policy (C-PRIV-03):</span>
                <span className="font-mono text-text-primary">90 Days Auto-Purge</span>
              </div>
              {currentEvent.expires_at && (
                <div className="flex items-center justify-between">
                  <span className="text-text-muted">Scheduled Expiry:</span>
                  <span className="font-mono text-amber-400">
                    {new Date(currentEvent.expires_at).toLocaleString()}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-text-muted">Worker Cleanup Daemon:</span>
                <span className="font-mono text-success">READY</span>
              </div>
            </div>
          </Card>
        </TabsContent>

        {/* Tab 4: Audit Trail & Compliance (Day 32) */}
        <TabsContent value="audit">
          <AuditLogViewer eventId={currentEvent.id} eventName={currentEvent.name} />
        </TabsContent>
      </Tabs>

      {/* Close Event Confirmation Dialog */}
      <Dialog open={closeDialogOpen} onClose={() => setCloseDialogOpen(false)}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-warning mb-1">
            <Lock className="w-5 h-5" />
            <DialogTitle>Close Event</DialogTitle>
          </div>
          <DialogDescription>
            Are you sure you want to close &ldquo;{currentEvent.name}&rdquo;?
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs text-text-muted space-y-2">
          <p>Closing this event will immediately:</p>
          <ul className="list-disc pl-5 space-y-1 text-text-primary">
            <li>Block new guests from joining with the invite code.</li>
            <li>Prevent new photo uploads to this event.</li>
            <li>Allow existing registered guests to continue viewing and downloading their matched photos.</li>
          </ul>
          <p className="pt-2 text-[11px] text-text-muted">
            You can reopen the event at any time from this dashboard.
          </p>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCloseDialogOpen(false)}
            disabled={lifecycleLoading}
          >
            Cancel
          </Button>
          <Button
            variant="amber"
            size="sm"
            onClick={handleCloseConfirm}
            disabled={lifecycleLoading}
          >
            {lifecycleLoading ? 'Closing Event…' : 'Confirm Close Event'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Reopen Event Confirmation Dialog */}
      <Dialog open={reopenDialogOpen} onClose={() => setReopenDialogOpen(false)}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-success mb-1">
            <RotateCcw className="w-5 h-5" />
            <DialogTitle>Reopen Event</DialogTitle>
          </div>
          <DialogDescription>
            Reactivate &ldquo;{currentEvent.name}&rdquo;?
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs text-text-muted space-y-2">
          <p>Reopening will restore this event to active status:</p>
          <ul className="list-disc pl-5 space-y-1 text-text-primary">
            <li>New guests may join using valid invite codes.</li>
            <li>Photo uploads will be resumed.</li>
          </ul>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setReopenDialogOpen(false)}
            disabled={lifecycleLoading}
          >
            Cancel
          </Button>
          <Button
            variant="default"
            size="sm"
            onClick={handleReopenConfirm}
            disabled={lifecycleLoading}
          >
            {lifecycleLoading ? 'Reopening…' : 'Reopen Event'}
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Archive & Purge Confirmation Dialog */}
      <Dialog open={archiveDialogOpen} onClose={() => setArchiveDialogOpen(false)}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-danger mb-1">
            <Trash2 className="w-5 h-5" />
            <DialogTitle>Archive &amp; Cascade Purge Event Data</DialogTitle>
          </div>
          <DialogDescription>
            Permanent deletion of all biometric and photo storage assets for &ldquo;{currentEvent.name}&rdquo;.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs text-text-muted space-y-2.5">
          <div className="p-3 rounded-lg bg-danger/10 border border-danger/30 text-danger text-xs font-semibold">
            Warning: This action is permanent and cannot be undone (C-PRIV-03).
          </div>
          <p>Archiving this event will immediately enqueue a background cleanup job:</p>
          <ul className="list-disc pl-5 space-y-1 text-text-primary text-xs">
            <li>
              Permanently delete all photo files from storage (<code className="text-amber-400">originals/</code>,{' '}
              <code className="text-amber-400">thumbs/</code>, and <code className="text-amber-400">selfies/</code>).
            </li>
            <li>Purge all 512-D face vectors and biometric embeddings.</li>
            <li>Delete all face detection records and match references.</li>
            <li>
              Retain event record marked as <code className="text-accent">archived</code> and immutable audit trail.
            </li>
          </ul>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setArchiveDialogOpen(false)}
            disabled={lifecycleLoading}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={handleArchiveConfirm}
            disabled={lifecycleLoading}
          >
            {lifecycleLoading ? 'Enqueuing Cleanup…' : 'Archive & Purge Permanently'}
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  )
}
