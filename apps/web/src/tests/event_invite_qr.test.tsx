// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { EventInviteShareCard } from '../components/EventInviteShareCard'
import { getInviteShareUrl } from '../lib/inviteShare'
import { JoinEvent } from '../pages/JoinEvent'

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'guest-1', email: 'guest@example.com' },
    profile: { id: 'guest-1', display_name: 'Guest One', role: 'guest' }
  })
}))

vi.mock('../hooks/useMembership', () => ({
  useMembership: () => ({
    joinEvent: vi.fn().mockResolvedValue({ result: null, error: null }),
    fetchMyMemberships: vi.fn().mockResolvedValue([]),
    myMemberships: [],
    loading: false,
    joining: false,
    error: null
  })
}))

describe('Event Invite QR, Shareable Link & Copy Code', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockResolvedValue(undefined)
      }
    })
  })

  it('renders QR code SVG, shareable link, and copy code controls', () => {
    const { container } = render(
      <EventInviteShareCard eventName="Maya & Arjun Wedding" plainCode="7X9K2P4M" />
    )

    expect(container.querySelector('svg')).not.toBeNull()
    const shareUrl = getInviteShareUrl('7X9K2P4M')
    expect(shareUrl).toContain('/join?code=7X9K2P4M')
    expect(screen.getByText(shareUrl)).toBeTruthy()
    expect(screen.getByText('7X9K2P4M')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Copy Link/i }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(shareUrl)

    fireEvent.click(screen.getByRole('button', { name: /Copy Code/i }))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('7X9K2P4M')
  })

  it('pre-fills join code input on /join?code=7X9K2P4M', () => {
    render(
      <MemoryRouter initialEntries={['/join?code=7x9k2p4m']}>
        <Routes>
          <Route path="/join" element={<JoinEvent />} />
        </Routes>
      </MemoryRouter>
    )

    const input = screen.getByLabelText(/8-Character Invitation Code/i) as HTMLInputElement
    expect(input.value).toBe('7X9K2P4M')
  })
})
