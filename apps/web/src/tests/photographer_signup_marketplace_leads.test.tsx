// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Signup } from '../pages/Signup'
import { EventList } from '../pages/EventList'
import { useAuthStore } from '../store/authStore'
import { supabase } from '../lib/supabase'

const { fetchMyEventsMock } = vi.hoisted(() => ({
  fetchMyEventsMock: vi.fn()
}))

vi.mock('../hooks/useEvent', () => ({
  useEvent: () => ({
    events: [],
    loading: false,
    error: null,
    fetchMyEvents: fetchMyEventsMock
  })
}))

const initialSignUp = useAuthStore.getState().signUp

describe('Photographer signup mobile number & marketplace leads', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    fetchMyEventsMock.mockReset()
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      loading: false,
      error: null,
      signUp: initialSignUp
    })
  })

  it('requires mobile number on Signup only when role is photographer', async () => {
    const signUpSpy = vi.fn().mockResolvedValue({
      error: null,
      needsEmailConfirmation: true
    })
    useAuthStore.setState({ signUp: signUpSpy })

    render(
      <MemoryRouter>
        <Signup />
      </MemoryRouter>
    )

    // Guest by default: no mobile number input shown
    expect(screen.queryByLabelText(/Mobile number/i)).toBeNull()

    fireEvent.change(screen.getByLabelText(/Full name/i), {
      target: { value: 'Riya Sharma' }
    })
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'riya@example.com' }
    })
    fireEvent.change(screen.getByLabelText(/Password/i), {
      target: { value: 'secret123' }
    })
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }))

    await waitFor(() => {
      expect(signUpSpy).toHaveBeenCalledWith(
        'riya@example.com',
        'secret123',
        'Riya Sharma',
        'guest',
        undefined
      )
    })

    signUpSpy.mockClear()

    // Switch to Photographer: mobile number becomes visible & required
    fireEvent.click(screen.getByRole('radio', { name: /Photographer/i }))
    const phoneInput = screen.getByLabelText(/Mobile number/i)
    expect(phoneInput).toBeTruthy()

    // Invalid short phone blocks submit cleanly
    fireEvent.change(phoneInput, { target: { value: '123' } })
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }))

    expect(
      screen.getByText(/Please enter a valid mobile number \(7 to 15 digits\)/i)
    ).toBeTruthy()
    expect(signUpSpy).not.toHaveBeenCalled()

    // Valid mobile number passes sanitized digits to signUp
    fireEvent.change(phoneInput, { target: { value: '98765 43210' } })
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }))

    await waitFor(() => {
      expect(signUpSpy).toHaveBeenCalledWith(
        'riya@example.com',
        'secret123',
        'Riya Sharma',
        'photographer',
        { countryCode: '+91', number: '9876543210' }
      )
    })
  })

  it('authStore.signUp enforces photographer mobile number and sends metadata to Supabase', async () => {
    const authSignUpSpy = vi.spyOn(supabase.auth, 'signUp').mockResolvedValue({
      data: { user: null, session: null },
      error: null
    } as never)

    const missingPhoneResult = await useAuthStore
      .getState()
      .signUp('studio@example.com', 'secret123', 'Studio One', 'photographer')

    expect(missingPhoneResult.error).toBeInstanceOf(Error)
    expect(authSignUpSpy).not.toHaveBeenCalled()

    const validResult = await useAuthStore
      .getState()
      .signUp('studio@example.com', 'secret123', 'Studio One', 'photographer', {
        countryCode: '+91',
        number: '99887-76655'
      })

    expect(validResult.error).toBeNull()
    expect(authSignUpSpy).toHaveBeenCalledWith({
      email: 'studio@example.com',
      password: 'secret123',
      options: {
        data: {
          display_name: 'Studio One',
          role: 'photographer',
          phone_country_code: '+91',
          phone_number: '9988776655'
        }
      }
    })
  })

  it('displays marketplace booking inquiries in EventList for any registered photographer', async () => {
    const limitMock = vi.fn().mockResolvedValue({
      data: [
        {
          id: 'lead-501',
          full_name: 'Ramesh Yadav',
          email: null,
          phone_country_code: '+91',
          phone_number: '9876543210',
          whatsapp_country_code: '+91',
          whatsapp_number: '9811122233',
          same_as_phone: false,
          event_location: 'Gaya, Bihar',
          event_date_text: '18 Feb 2027',
          event_type: 'Wedding / Reception',
          price_range: '₹50,000 – ₹1,00,000',
          status: 'new',
          created_at: '2026-12-17T08:00:00Z'
        }
      ],
      error: null
    })
    const orderMock = vi.fn().mockReturnValue({ limit: limitMock })
    const selectMock = vi.fn().mockReturnValue({ order: orderMock })

    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'booking_leads') {
        return { select: selectMock } as never
      }
      return { select: vi.fn() } as never
    })

    useAuthStore.setState({
      user: { id: 'photo-2' } as never,
      profile: {
        id: 'photo-2',
        display_name: 'Studio Two',
        avatar_url: null,
        role: 'photographer',
        phone_country_code: '+91',
        phone_number: '9988776655',
        created_at: '2026-12-17T07:00:00Z'
      }
    })

    render(
      <MemoryRouter>
        <EventList />
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText(/Client Booking Inquiries \(1\)/i)).toBeTruthy()
      expect(screen.getByText('Ramesh Yadav')).toBeTruthy()
      expect(screen.getByText('Gaya, Bihar')).toBeTruthy()
    })
  })
})
