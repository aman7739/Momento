import React, { useEffect, useState, useMemo } from 'react'
import {
  ShieldCheck,
  Download,
  Calendar,
  Clock,
  Filter,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Lock,
  ChevronDown,
  ChevronUp
} from 'lucide-react'
import { Card } from './ui/card'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { useAudit } from '../hooks/useAudit'
import type { AuditLogEntry } from '../types/database'

interface AuditLogViewerProps {
  eventId: string
  eventName: string
}

const RETENTION_OPTIONS = [30, 60, 90, 180]

export const AuditLogViewer: React.FC<AuditLogViewerProps> = ({ eventId, eventName }) => {
  const {
    auditEntries,
    complianceSummary,
    loading,
    fetchAuditLog,
    fetchComplianceSummary,
    updateRetentionPolicy,
    downloadAuditTrail
  } = useAudit()

  const [selectedFilter, setSelectedFilter] = useState<string>('all')
  const [expandedEntryId, setExpandedEntryId] = useState<string | null>(null)
  const [updatingPolicy, setUpdatingPolicy] = useState<boolean>(false)
  const [exporting, setExporting] = useState<boolean>(false)

  useEffect(() => {
    if (eventId) {
      fetchAuditLog(eventId)
      fetchComplianceSummary(eventId)
    }
  }, [eventId, fetchAuditLog, fetchComplianceSummary])

  const filteredEntries = useMemo(() => {
    if (selectedFilter === 'all') return auditEntries
    if (selectedFilter === 'moderation') {
      return auditEntries.filter(
        (e) => e.action.includes('match') || e.action.includes('moderate')
      )
    }
    if (selectedFilter === 'consent') {
      return auditEntries.filter((e) => e.action.includes('consent'))
    }
    if (selectedFilter === 'lifecycle') {
      return auditEntries.filter(
        (e) => e.action.includes('event') || e.action.includes('retention')
      )
    }
    return auditEntries
  }, [auditEntries, selectedFilter])

  const handleRetentionChange = async (days: number) => {
    if (days === complianceSummary?.retention_days) return
    setUpdatingPolicy(true)
    await updateRetentionPolicy(eventId, days)
    setUpdatingPolicy(false)
    fetchAuditLog(eventId)
  }

  const handleExport = async () => {
    setExporting(true)
    await downloadAuditTrail(eventId)
    setExporting(false)
  }

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'event_closed':
        return <Badge variant="warning">EVENT CLOSED</Badge>
      case 'event_reopened':
        return <Badge variant="success">EVENT REOPENED</Badge>
      case 'event_archived':
        return <Badge variant="destructive">EVENT ARCHIVED</Badge>
      case 'match_accepted':
      case 'match_moderated':
        return <Badge variant="success">MATCH ACCEPTED</Badge>
      case 'match_rejected':
        return <Badge variant="destructive">MATCH REJECTED</Badge>
      case 'consent_withdrawn':
        return <Badge variant="destructive">CONSENT WITHDRAWN</Badge>
      case 'retention_policy_updated':
        return <Badge variant="secondary">RETENTION UPDATED</Badge>
      default:
        return <Badge variant="secondary">{action.toUpperCase()}</Badge>
    }
  }

  const getActionIcon = (action: string) => {
    if (action.includes('closed') || action.includes('lock')) {
      return <Lock className="w-4 h-4 text-warning" />
    }
    if (action.includes('accepted')) {
      return <CheckCircle2 className="w-4 h-4 text-success" />
    }
    if (action.includes('rejected') || action.includes('withdrawn') || action.includes('archived')) {
      return <XCircle className="w-4 h-4 text-danger" />
    }
    if (action.includes('reopened')) {
      return <RotateCcw className="w-4 h-4 text-success" />
    }
    return <Clock className="w-4 h-4 text-accent" />
  }

  return (
    <div className="space-y-6">
      {/* Compliance Scorecard */}
      {complianceSummary && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Card className="p-4 bg-surface border-border">
            <span className="text-xs text-text-secondary block mb-1.5">
              Consents Granted
            </span>
            <span className="text-2xl font-medium font-mono text-success tabular-figures">
              {complianceSummary.consents_granted}
            </span>
            <span className="text-xs text-text-muted block mt-1 tabular-figures">
              {complianceSummary.consents_withdrawn} withdrawn
            </span>
          </Card>

          <Card className="p-4 bg-surface border-border">
            <span className="text-xs text-text-secondary block mb-1.5">
              Match Moderation
            </span>
            <span className="text-2xl font-medium font-mono text-accent tabular-figures">
              {complianceSummary.matches_accepted + complianceSummary.matches_rejected}
            </span>
            <span className="text-xs text-text-muted block mt-1 tabular-figures">
              {complianceSummary.matches_accepted} accepted &middot; {complianceSummary.matches_rejected} rejected
            </span>
          </Card>

          <Card className="p-4 bg-surface border-border">
            <span className="text-xs text-text-secondary block mb-1.5">
              Retention Days
            </span>
            <span className="text-2xl font-medium font-mono text-text-primary tabular-figures">
              {complianceSummary.retention_days} Days
            </span>
            <span className="text-xs text-text-muted block mt-1 tabular-figures">
              {complianceSummary.days_remaining}d remaining
            </span>
          </Card>

          <Card className="p-4 bg-surface border-border">
            <span className="text-xs text-text-secondary block mb-1.5">
              Audit Events
            </span>
            <span className="text-2xl font-medium font-mono text-text-primary tabular-figures">
              {complianceSummary.audit_events_count}
            </span>
            <span className="text-xs text-text-muted block mt-1">Immutable records</span>
          </Card>
        </div>
      )}

      {/* Retention Policy Configuration Card */}
      <Card className="p-5 bg-surface border-border">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h4 className="text-sm font-medium text-text-primary flex items-center gap-2">
              <Calendar className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
              Event Retention Policy
            </h4>
            <p className="text-xs text-text-secondary mt-1 leading-relaxed">
              Define how long photos and biometric face vectors are retained before automated cascade deletion (C-PRIV-03).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {RETENTION_OPTIONS.map((days) => (
              <Button
                key={days}
                variant={complianceSummary?.retention_days === days ? 'amber' : 'outline'}
                size="sm"
                onClick={() => handleRetentionChange(days)}
                disabled={updatingPolicy || complianceSummary?.status === 'archived'}
                className="font-mono text-xs tabular-figures"
              >
                {days}d
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {/* Audit Log Header & Controls */}
      <Card className="bg-surface border-border overflow-hidden">
        <div className="p-5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-medium text-text-primary flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-success" strokeWidth={1.5} />
              Compliance Audit Trail
            </h3>
            <p className="text-xs text-text-secondary mt-0.5">
              DPDP Article 8 verifiable audit trail for &ldquo;{eventName}&rdquo;.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExport}
              disabled={exporting || auditEntries.length === 0}
              className="text-xs border-border"
            >
              <Download className="w-3.5 h-3.5 mr-1.5" strokeWidth={1.5} />
              {exporting ? 'Exporting…' : 'Export Audit JSON'}
            </Button>
          </div>
        </div>

        {/* Action Category Filters */}
        <div className="px-5 py-3 bg-surface-2 border-b border-border flex flex-wrap items-center gap-2 text-xs">
          <span className="text-text-secondary font-medium flex items-center gap-1.5 mr-2">
            <Filter className="w-3.5 h-3.5" strokeWidth={1.5} /> Filter:
          </span>
          {(['all', 'moderation', 'consent', 'lifecycle'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setSelectedFilter(filter)}
              className={`px-2.5 py-1 rounded-md capitalize font-mono text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                selectedFilter === filter
                  ? 'bg-accent text-accent-ink font-medium'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>

        {/* Entries List */}
        <div className="divide-y divide-border/60">
          {loading && auditEntries.length === 0 ? (
            <div className="py-12 text-center text-xs text-text-muted font-mono">
              Loading compliance audit trail…
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="py-12 text-center text-xs text-text-muted">
              No audit records match the selected filter.
            </div>
          ) : (
            filteredEntries.map((entry: AuditLogEntry) => {
              const isExpanded = expandedEntryId === entry.id
              return (
                <div key={entry.id} className="p-4 hover:bg-surface-2/40 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div className="p-1.5 rounded-lg bg-surface border border-border flex-shrink-0">
                        {getActionIcon(entry.action)}
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          {getActionBadge(entry.action)}
                          <span className="text-xs font-semibold text-text-primary">
                            by {entry.actor_name}
                          </span>
                          <span className="text-[10px] font-mono text-text-muted">
                            ({entry.actor_role})
                          </span>
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          Target: <span className="font-mono text-text-primary">{entry.target_type}</span>
                          {entry.target_id && (
                            <span className="font-mono text-text-muted"> ({entry.target_id.slice(0, 8)}…)</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <span className="text-xs font-mono text-text-muted">
                        {new Date(entry.created_at).toLocaleString(undefined, {
                          dateStyle: 'short',
                          timeStyle: 'medium'
                        })}
                      </span>
                      <button
                        onClick={() => setExpandedEntryId(isExpanded ? null : entry.id)}
                        className="p-1 rounded text-text-muted hover:text-text-primary hover:bg-surface"
                        aria-label="Toggle metadata details"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expandable Metadata Detail */}
                  {isExpanded && (
                    <div className="mt-3 p-3 rounded-lg bg-surface-2 border border-border text-[11px] font-mono overflow-x-auto">
                      <span className="text-text-muted block mb-1">AUDIT METADATA:</span>
                      <pre className="text-text-primary">
                        {JSON.stringify(entry.metadata, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </Card>
    </div>
  )
}
