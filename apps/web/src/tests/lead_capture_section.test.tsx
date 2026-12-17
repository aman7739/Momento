// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LeadCaptureSection } from '../components/LeadCaptureSection'

vi.mock('../hooks/useAuth', () => ({
  useAuth: vi.fn(() => ({
    user: null,
    isPhotographer: false
  }))
}))

describe('LeadCaptureSection Landing Showcase', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the inquiry card, split editorial copy, and interactive preview submission', () => {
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

    const nameInput = screen.getByLabelText(/What is your name\?/i) as HTMLInputElement
    const emailInput = screen.getByLabelText(/And your email\?/i) as HTMLInputElement
    const phoneInput = screen.getByLabelText(/Can we have your contact number\?/i) as HTMLInputElement
    const dateInput = screen.getByLabelText(/When is your shoot happening\?/i) as HTMLInputElement

    fireEvent.change(nameInput, { target: { value: 'Riya Sharma' } })
    fireEvent.change(emailInput, { target: { value: 'riya@example.com' } })
    fireEvent.change(phoneInput, { target: { value: '9876543210' } })
    fireEvent.change(dateInput, { target: { value: 'January 2027' } })

    const submitBtn = screen.getByRole('button', { name: /Preview/i })
    fireEvent.click(submitBtn)

    expect(screen.getByText(/Inquiry preview received/i)).toBeTruthy()
    expect(screen.getByText(/Thanks, Riya Sharma/i)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /Reset form preview/i }))
    expect(
      screen.getByRole('heading', { name: /Looking for a photographer\?/i })
    ).toBeTruthy()
  })
})
