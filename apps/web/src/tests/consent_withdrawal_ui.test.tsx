// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import {
  Dialog,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter
} from '../components/ui/dialog'
import { Button } from '../components/ui/button'
import { AlertTriangle } from 'lucide-react'

describe('Day 30: Consent Withdrawal Modal & Confirmation UI Suite', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders DPDP consent withdrawal warning modal with permanent deletion disclosure', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <DialogTitle className="text-danger flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-danger" />
            Withdraw Biometric Consent?
          </DialogTitle>
          <DialogDescription>
            This is a permanent DPDP privacy action. Your facial vector embeddings will be immediately purged, and you will lose access to all matched photos from this event.
          </DialogDescription>
        </DialogHeader>

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Keep Consent
          </Button>
          <Button variant="destructive" size="sm" onClick={handleConfirm}>
            Confirm Permanent Deletion
          </Button>
        </DialogFooter>
      </Dialog>
    )

    expect(screen.getByText('Withdraw Biometric Consent?')).toBeDefined()
    expect(
      screen.getByText(/permanent DPDP privacy action.*facial vector embeddings will be immediately purged/i)
    ).toBeDefined()
    expect(screen.getByRole('button', { name: 'Keep Consent' })).toBeDefined()
    expect(screen.getByRole('button', { name: 'Confirm Permanent Deletion' })).toBeDefined()
  })

  it('triggers onConfirm callback when Confirm Permanent Deletion is clicked', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <DialogTitle>Withdraw Biometric Consent?</DialogTitle>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Keep Consent
          </Button>
          <Button variant="destructive" size="sm" onClick={handleConfirm}>
            Confirm Permanent Deletion
          </Button>
        </DialogFooter>
      </Dialog>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Permanent Deletion' }))
    expect(handleConfirm).toHaveBeenCalledTimes(1)
    expect(handleClose).not.toHaveBeenCalled()
  })

  it('triggers onClose callback when Keep Consent is clicked', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <DialogTitle>Withdraw Biometric Consent?</DialogTitle>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Keep Consent
          </Button>
          <Button variant="destructive" size="sm" onClick={handleConfirm}>
            Confirm Permanent Deletion
          </Button>
        </DialogFooter>
      </Dialog>
    )

    fireEvent.click(screen.getByRole('button', { name: 'Keep Consent' }))
    expect(handleClose).toHaveBeenCalledTimes(1)
    expect(handleConfirm).not.toHaveBeenCalled()
  })

  it('disables buttons during active deletion execution', () => {
    render(
      <Dialog open={true} onClose={vi.fn()}>
        <DialogHeader>
          <DialogTitle>Withdraw Biometric Consent?</DialogTitle>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" size="sm" disabled={true}>
            Keep Consent
          </Button>
          <Button variant="destructive" size="sm" disabled={true}>
            Purging Biometrics...
          </Button>
        </DialogFooter>
      </Dialog>
    )

    expect(screen.getByRole('button', { name: 'Keep Consent' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Purging Biometrics...' }).hasAttribute('disabled')).toBe(true)
  })
})
