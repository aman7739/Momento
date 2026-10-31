// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ExpiryNoticeBanner } from '../components/ExpiryNoticeBanner'
import { AuditLogViewer } from '../components/AuditLogViewer'
import * as useAuditModule from '../hooks/useAudit'

describe('Day 32: Retention & Audit UI Test Suite', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  describe('ExpiryNoticeBanner Component', () => {
    it('renders upcoming expiry warning with days remaining and consequences disclosure', () => {
      render(
        <ExpiryNoticeBanner
          notice={{
            event_id: 'evt-01',
            event_name: 'Summer Wedding',
            status: 'active',
            user_role: 'owner',
            expires_at: '2026-11-05T12:00:00Z',
            retention_days: 30,
            days_remaining: 5,
            hours_remaining: 120,
            is_expired: false
          }}
        />
      )

      expect(screen.getByText('Data Retention Notice:')).toBeDefined()
      expect(screen.getByText('Summer Wedding')).toBeDefined()
      expect(screen.getByText(/scheduled for automated data purge in/i)).toBeDefined()
      expect(screen.getByText(/5 days/i)).toBeDefined()
      expect(screen.getByText(/120h remaining/i)).toBeDefined()
    })

    it('renders urgent style and expired messaging when event has expired', () => {
      render(
        <ExpiryNoticeBanner
          notice={{
            event_id: 'evt-02',
            event_name: 'Tech Conference',
            status: 'active',
            user_role: 'owner',
            expires_at: '2026-10-31T00:00:00Z',
            retention_days: 90,
            days_remaining: 0,
            hours_remaining: 0,
            is_expired: true
          }}
        />
      )

      expect(screen.getByText(/This event has reached its retention expiry/i)).toBeDefined()
    })
  })

  describe('AuditLogViewer Component', () => {
    it('renders compliance scorecard, audit entries, and filter buttons', () => {
      const mockFetchAuditLog = vi.fn()
      const mockFetchComplianceSummary = vi.fn()
      const mockUpdateRetentionPolicy = vi.fn()
      const mockDownloadAuditTrail = vi.fn()

      vi.spyOn(useAuditModule, 'useAudit').mockReturnValue({
        auditEntries: [
          {
            id: 'a-1',
            event_id: 'evt-100',
            actor_id: 'u-1',
            actor_name: 'Photographer AK',
            actor_avatar: null,
            actor_role: 'photographer',
            action: 'event_closed',
            target_type: 'event',
            target_id: 'evt-100',
            metadata: { new_status: 'closed' },
            created_at: '2026-10-31T10:00:00Z'
          },
          {
            id: 'a-2',
            event_id: 'evt-100',
            actor_id: 'u-2',
            actor_name: 'Guest Maya',
            actor_avatar: null,
            actor_role: 'guest',
            action: 'consent_withdrawn',
            target_type: 'consent',
            target_id: 'evt-100',
            metadata: { embeddings_deleted: 3 },
            created_at: '2026-10-31T11:00:00Z'
          }
        ],
        totalCount: 2,
        complianceSummary: {
          event_id: 'evt-100',
          event_name: 'Grand Gala',
          status: 'active',
          retention_days: 90,
          expires_at: '2027-01-30T00:00:00Z',
          created_at: '2026-10-31T00:00:00Z',
          days_remaining: 90,
          hours_remaining: 2160,
          is_expired: false,
          total_members: 30,
          consents_granted: 25,
          consents_withdrawn: 1,
          matches_auto: 80,
          matches_accepted: 10,
          matches_rejected: 2,
          matches_review: 0,
          photos_total: 100,
          faces_total: 200,
          audit_events_count: 2
        },
        upcomingExpiries: [],
        loading: false,
        error: null,
        fetchAuditLog: mockFetchAuditLog,
        fetchComplianceSummary: mockFetchComplianceSummary,
        fetchUpcomingExpiries: vi.fn(),
        updateRetentionPolicy: mockUpdateRetentionPolicy,
        downloadAuditTrail: mockDownloadAuditTrail
      })

      render(<AuditLogViewer eventId="evt-100" eventName="Grand Gala" />)

      // Scorecard verified
      expect(screen.getByText('Consents Granted')).toBeDefined()
      expect(screen.getByText('25')).toBeDefined()
      expect(screen.getByText('Retention Days')).toBeDefined()
      expect(screen.getByText('90 Days')).toBeDefined()

      // Audit entries verified
      expect(screen.getByText('EVENT CLOSED')).toBeDefined()
      expect(screen.getByText('CONSENT WITHDRAWN')).toBeDefined()
      expect(screen.getByText('by Photographer AK')).toBeDefined()
      expect(screen.getByText('by Guest Maya')).toBeDefined()

      // Filter button interaction
      const moderationFilter = screen.getByRole('button', { name: 'moderation' })
      fireEvent.click(moderationFilter)
      expect(screen.getByText(/No audit records match the selected filter/i)).toBeDefined()

      // Reset to all
      const allFilter = screen.getByRole('button', { name: 'all' })
      fireEvent.click(allFilter)
      expect(screen.getByText('EVENT CLOSED')).toBeDefined()

      // Export button click
      const exportBtn = screen.getByRole('button', { name: /Export Audit JSON/i })
      fireEvent.click(exportBtn)
      expect(mockDownloadAuditTrail).toHaveBeenCalledWith('evt-100')
    })
  })
})
