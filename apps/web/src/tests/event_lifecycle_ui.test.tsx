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
import { Lock, RotateCcw, Trash2 } from 'lucide-react'

describe('Day 31: Event Lifecycle Confirmation Dialogs UI Suite', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders Close Event dialog with consequence disclosures and confirms action', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-warning mb-1">
            <Lock className="w-5 h-5" />
            <DialogTitle>Close Event</DialogTitle>
          </div>
          <DialogDescription>
            Are you sure you want to close &ldquo;Summer Wedding&rdquo;?
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs">
          <p>Closing this event will immediately:</p>
          <ul>
            <li>Block new guests from joining or enrolling.</li>
            <li>Prevent any new photo uploads to the event gallery.</li>
          </ul>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="amber" size="sm" onClick={handleConfirm}>
            Confirm Close Event
          </Button>
        </DialogFooter>
      </Dialog>
    )

    expect(screen.getByRole('heading', { name: 'Close Event' })).toBeDefined()
    expect(screen.getByText(/Block new guests from joining or enrolling/i)).toBeDefined()
    expect(screen.getByText(/Prevent any new photo uploads/i)).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Close Event' }))
    expect(handleConfirm).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('renders Reopen Event dialog and confirms action', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-success mb-1">
            <RotateCcw className="w-5 h-5" />
            <DialogTitle>Reopen Event</DialogTitle>
          </div>
          <DialogDescription>
            Reactivate &ldquo;Summer Wedding&rdquo;?
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs">
          <p>Reopening will restore this event to active status:</p>
          <ul>
            <li>Guests may join using valid invite codes.</li>
            <li>Photo uploads will be resumed.</li>
          </ul>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="default" size="sm" onClick={handleConfirm}>
            Reopen Event
          </Button>
        </DialogFooter>
      </Dialog>
    )

    expect(screen.getByRole('heading', { name: 'Reopen Event' })).toBeDefined()
    expect(screen.getByText(/Guests may join using valid invite codes/i)).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Reopen Event' }))
    expect(handleConfirm).toHaveBeenCalledTimes(1)
  })

  it('renders Archive & Purge dialog with warning banner and triggers confirmation', () => {
    const handleClose = vi.fn()
    const handleConfirm = vi.fn()

    render(
      <Dialog open={true} onClose={handleClose}>
        <DialogHeader>
          <div className="flex items-center gap-2 text-danger mb-1">
            <Trash2 className="w-5 h-5" />
            <DialogTitle>Archive & Cascade Purge Event Data</DialogTitle>
          </div>
          <DialogDescription>
            Permanent deletion of all biometric and photo storage assets for &ldquo;Summer Wedding&rdquo;.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-xs">
          <div>Warning: This action is permanent and cannot be undone (C-PRIV-03).</div>
          <ul>
            <li>Permanently delete all photo files from storage (originals/, thumbs/, selfies/).</li>
            <li>Purge all 512-D face vectors and biometric embeddings.</li>
            <li>Delete all face detection records and match references.</li>
          </ul>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="destructive" size="sm" onClick={handleConfirm}>
            Archive & Purge Permanently
          </Button>
        </DialogFooter>
      </Dialog>
    )

    expect(screen.getByText('Archive & Cascade Purge Event Data')).toBeDefined()
    expect(screen.getByText(/Warning: This action is permanent and cannot be undone \(C-PRIV-03\)/i)).toBeDefined()
    expect(screen.getByText(/Permanently delete all photo files from storage/i)).toBeDefined()

    fireEvent.click(screen.getByRole('button', { name: 'Archive & Purge Permanently' }))
    expect(handleConfirm).toHaveBeenCalledTimes(1)
  })
})
