import { useState, useCallback } from 'react'
import {
  getAuditLog,
  getEventComplianceSummary,
  getUpcomingExpiries,
  setEventRetentionPolicy,
  exportAuditTrail
} from '../lib/compliance'
import type {
  AuditLogEntry,
  EventComplianceSummary,
  UpcomingExpiryNotice
} from '../types/database'

export function useAudit() {
  const [auditEntries, setAuditEntries] = useState<AuditLogEntry[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [complianceSummary, setComplianceSummary] = useState<EventComplianceSummary | null>(null)
  const [upcomingExpiries, setUpcomingExpiries] = useState<UpcomingExpiryNotice[]>([])
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const fetchAuditLog = useCallback(
    async (eventId: string, actionFilter?: string, limit: number = 50, offset: number = 0) => {
      setLoading(true)
      setError(null)
      const { data, error: fetchErr } = await getAuditLog(eventId, actionFilter, limit, offset)
      setLoading(false)

      if (fetchErr || !data) {
        setError(fetchErr?.message || 'Failed to fetch audit log')
        return []
      }

      setAuditEntries(data.entries)
      setTotalCount(data.total_count)
      return data.entries
    },
    []
  )

  const fetchComplianceSummary = useCallback(async (eventId: string) => {
    setLoading(true)
    setError(null)
    const { data, error: summaryErr } = await getEventComplianceSummary(eventId)
    setLoading(false)

    if (summaryErr || !data) {
      setError(summaryErr?.message || 'Failed to fetch compliance summary')
      return null
    }

    setComplianceSummary(data)
    return data
  }, [])

  const fetchUpcomingExpiries = useCallback(async (daysThreshold: number = 7) => {
    const { data, error: expiriesErr } = await getUpcomingExpiries(daysThreshold)
    if (expiriesErr || !data) {
      return []
    }
    setUpcomingExpiries(data.upcoming_expiries)
    return data.upcoming_expiries
  }, [])

  const updateRetentionPolicy = useCallback(async (eventId: string, retentionDays: number) => {
    setLoading(true)
    setError(null)
    const { data, error: policyErr } = await setEventRetentionPolicy(eventId, retentionDays)
    setLoading(false)

    if (policyErr || !data?.success) {
      setError(policyErr?.message || 'Failed to update retention policy')
      return false
    }

    setComplianceSummary(prev =>
      prev
        ? {
            ...prev,
            retention_days: data.retention_days,
            expires_at: data.expires_at
          }
        : null
    )
    return true
  }, [])

  const downloadAuditTrail = useCallback(async (eventId: string) => {
    const { data, error: exportErr } = await exportAuditTrail(eventId)
    if (exportErr || !data) {
      setError(exportErr?.message || 'Failed to export audit trail')
      return false
    }

    // Format json export payload
    const jsonBlob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json'
    })
    const downloadUrl = URL.createObjectURL(jsonBlob)
    const link = document.createElement('a')
    link.href = downloadUrl
    link.download = `facefind-audit-${data.event_name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(downloadUrl)
    return true
  }, [])

  return {
    auditEntries,
    totalCount,
    complianceSummary,
    upcomingExpiries,
    loading,
    error,
    fetchAuditLog,
    fetchComplianceSummary,
    fetchUpcomingExpiries,
    updateRetentionPolicy,
    downloadAuditTrail
  }
}
