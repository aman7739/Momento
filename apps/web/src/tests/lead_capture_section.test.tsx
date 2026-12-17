// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LeadCaptureSection } from '../components/LeadCaptureSection'
import { buildWhatsAppLeadUrl } from '../lib/leads'
import { supabase } from '../lib/supabase'

vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: null,
    isPhotographer: false
  }))
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn()
  }
}))

describe('LeadCaptureSection Active Inquiry Form', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits lead to Supabase with optional email left blank and separate WhatsApp number', async () => {
    vi.mocked(supabase.rpc).mockResolvedValue({
      data: { success: true, lead_id: 'lead-101', status: 'new' },
      error: null
    } as never)

    render(
      <MemoryRouter>
        <LeadCaptureSection />
      </MemoryRouter>
    )

    expect(
      screen.getByRole('heading', { name: /Capture interest with forms/i })
    ).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: /Looking for a photographer\?/i })
    ).toBeTruthy()
    expect(
      screen.getByText(/shared with registered photographers on Momento/i)
    ).toBeTruthy()

    // Leave email empty (Tier-3 friendly)
    fireEvent.change(screen.getByLabelText(/Your name/i), {
      target: { value: 'Ramesh Yadav' }
    })
    fireEvent.change(screen.getByLabelText(/Contact phone number/i), {
      target: { value: '98765 43210' }
    })

    // Uncheck "same as phone" and provide separate WhatsApp number
    const sameWaCheckbox = screen.getByLabelText(
      /WhatsApp number for event details is the same as phone/i
    ) as HTMLInputElement
    expect(sameWaCheckbox.checked).toBe(true)
    fireEvent.click(sameWaCheckbox)

    fireEvent.change(screen.getByLabelText(/WhatsApp number \(for details\)/i), {
      target: { value: '98111-22233' }
    })
    fireEvent.change(screen.getByLabelText(/Event location/i), {
      target: { value: 'Gaya, Bihar' }
    })
    fireEvent.change(screen.getByLabelText(/Date of event/i), {
      target: { value: '18 Feb 2027' }
    })
    fireEvent.change(screen.getByLabelText(/Type of event/i), {
      target: { value: 'Wedding / Reception' }
    })
    fireEvent.change(screen.getByLabelText(/Price range/i), {
      target: { value: '₹50,000 – ₹1,00,000' }
    })

    fireEvent.click(screen.getByRole('button', { name: /Send booking inquiry/i }))

    await waitFor(() => {
      expect(screen.getByText(/Inquiry submitted/i)).toBeTruthy()
    })

    expect(supabase.rpc).toHaveBeenCalledWith('submit_booking_lead', {
      p_full_name: 'Ramesh Yadav',
      p_phone_country_code: '+91',
      p_phone_number: '9876543210',
      p_same_as_phone: false,
      p_whatsapp_country_code: '+91',
      p_whatsapp_number: '9811122233',
      p_email: null,
      p_event_location: 'Gaya, Bihar',
      p_event_date_text: '18 Feb 2027',
      p_event_type: 'Wedding / Reception',
      p_price_range: '₹50,000 – ₹1,00,000'
    })

    expect(screen.getByText(/\+91 98111-22233/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Submit another inquiry/i }))
    expect(
      screen.getByRole('heading', { name: /Looking for a photographer\?/i })
    ).toBeTruthy()
    expect(
      screen.getByText(/shared with registered photographers on Momento/i)
    ).toBeTruthy()
  })

  it('builds valid WhatsApp share link with event details', () => {
    const waUrl = buildWhatsAppLeadUrl({
      full_name: 'Riya Sharma',
      phone_country_code: '+91',
      phone_number: '9876543210',
      whatsapp_country_code: '+91',
      whatsapp_number: '9811122233',
      event_type: 'Wedding / Reception',
      event_date_text: '18 Feb 2027',
      event_location: 'Jaipur',
      price_range: '₹1,00,000 – ₹2,50,000'
    })

    expect(waUrl.startsWith('https://wa.me/919811122233?text=')).toBe(true)
    expect(decodeURIComponent(waUrl)).toContain('Riya Sharma')
    expect(decodeURIComponent(waUrl)).toContain('Jaipur')
  })
})
