// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { Login } from '../pages/Login'
import { ResetPassword } from '../pages/ResetPassword'
import { useAuthStore } from '../store/authStore'
import type { User } from '@supabase/supabase-js'

describe('Forgot password & reset password flows', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useAuthStore.setState({
      user: null,
      session: null,
      profile: null,
      loading: false,
      error: null
    })
  })

  it('switches Login to forgot-password mode and sends reset email', async () => {
    const resetSpy = vi.fn().mockResolvedValue({ error: null })
    useAuthStore.setState({ requestPasswordReset: resetSpy })

    render(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    )

    fireEvent.click(screen.getByRole('button', { name: /Forgot password\?/i }))
    expect(screen.getByText('Reset your password')).toBeDefined()

    const emailInput = screen.getByLabelText(/Email address/i)
    fireEvent.change(emailInput, { target: { value: 'guest@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /Send Reset Link/i }))

    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledWith('guest@example.com')
      expect(screen.getByText('Reset Email Sent')).toBeDefined()
    })
  })

  it('validates matching passwords on ResetPassword and updates password', async () => {
    const updateSpy = vi.fn().mockResolvedValue({ error: null })
    useAuthStore.setState({
      user: { id: 'u1', email: 'guest@example.com' } as unknown as User,
      loading: false,
      updatePassword: updateSpy
    })

    render(
      <MemoryRouter>
        <ResetPassword />
      </MemoryRouter>
    )

    fireEvent.change(screen.getByLabelText(/^New password$/i), {
      target: { value: 'secret123' }
    })
    fireEvent.change(screen.getByLabelText(/Confirm new password/i), {
      target: { value: 'different' }
    })
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }))

    expect(screen.getByText('Passwords do not match.')).toBeDefined()
    expect(updateSpy).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText(/Confirm new password/i), {
      target: { value: 'secret123' }
    })
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }))

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('secret123')
      expect(screen.getByText('Password Updated')).toBeDefined()
    })
  })
})
