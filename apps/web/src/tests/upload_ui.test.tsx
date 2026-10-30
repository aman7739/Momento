// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { ProgressBar } from '../components/ProgressBar'
import { UploadDropzone } from '../components/UploadDropzone'

describe('Upload UI Components (Day 10 / C-PERF-01 / C-SEC-04)', () => {
  afterEach(() => {
    cleanup()
  })
  describe('ProgressBar Component', () => {
    it('renders progress bar with correct percentage and aria attributes', () => {
      render(<ProgressBar progress={65} label="Uploading ceremony.jpg" />)

      const progressbar = screen.getByRole('progressbar')
      expect(progressbar).toBeDefined()
      expect(progressbar.getAttribute('aria-valuenow')).toBe('65')
      expect(screen.getByText('Uploading ceremony.jpg')).toBeDefined()
      expect(screen.getByText('65%')).toBeDefined()
    })

    it('clamps negative values to 0% and values above 100 to 100%', () => {
      const { rerender } = render(<ProgressBar progress={-15} />)
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('0')
      expect(screen.getByText('0%')).toBeDefined()

      rerender(<ProgressBar progress={150} />)
      expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('100')
      expect(screen.getByText('100%')).toBeDefined()
    })

    it('applies success and error styling appropriately', () => {
      const { rerender } = render(<ProgressBar progress={100} status="success" />)
      expect(screen.getByText('100%').className).toContain('text-success')

      rerender(<ProgressBar progress={45} status="error" />)
      expect(screen.getByText('45%').className).toContain('text-danger')
    })
  })

  describe('UploadDropzone Component', () => {
    it('renders dropzone with instructions and format badges', () => {
      const onFilesSelected = vi.fn()
      render(<UploadDropzone onFilesSelected={onFilesSelected} />)

      expect(screen.getByText(/drag & drop event photos here/i)).toBeDefined()
      expect(screen.getByText(/jpeg, png, webp/i)).toBeDefined()
      expect(screen.getByText(/max 50mb \/ photo/i)).toBeDefined()
      expect(screen.getByText(/4 concurrent uploads/i)).toBeDefined()
    })

    it('processes and accepts valid image files through file input', () => {
      const onFilesSelected = vi.fn()
      render(<UploadDropzone onFilesSelected={onFilesSelected} />)

      const input = screen.getByTestId('dropzone-file-input')
      const validFile1 = new File(['dummy content 1'], 'photo1.jpg', { type: 'image/jpeg' })
      const validFile2 = new File(['dummy content 2'], 'photo2.webp', { type: 'image/webp' })

      fireEvent.change(input, {
        target: { files: [validFile1, validFile2] }
      })

      expect(onFilesSelected).toHaveBeenCalledTimes(1)
      expect(onFilesSelected).toHaveBeenCalledWith([validFile1, validFile2])
    })

    it('rejects unsupported file formats and triggers rejected callback', () => {
      const onFilesSelected = vi.fn()
      const onFilesRejected = vi.fn()
      render(
        <UploadDropzone
          onFilesSelected={onFilesSelected}
          onFilesRejected={onFilesRejected}
        />
      )

      const input = screen.getByTestId('dropzone-file-input')
      const invalidFile = new File(['executable binary'], 'malicious.exe', {
        type: 'application/x-msdownload'
      })

      fireEvent.change(input, {
        target: { files: [invalidFile] }
      })

      expect(onFilesSelected).not.toHaveBeenCalled()
      expect(onFilesRejected).toHaveBeenCalledTimes(1)
      expect(onFilesRejected.mock.calls[0]?.[0]?.[0]?.reason).toContain('Unsupported format')
      expect(screen.getByText(/skipped/i)).toBeDefined()
    })

    it('rejects files exceeding the 50MB size limit (C-SEC-04)', () => {
      const onFilesSelected = vi.fn()
      const onFilesRejected = vi.fn()
      render(
        <UploadDropzone
          onFilesSelected={onFilesSelected}
          onFilesRejected={onFilesRejected}
          maxSizeBytes={1024 * 1024} // 1MB cap for testing
        />
      )

      const input = screen.getByTestId('dropzone-file-input')
      const hugeFile = new File([new ArrayBuffer(2 * 1024 * 1024)], 'huge.jpg', {
        type: 'image/jpeg'
      })

      fireEvent.change(input, {
        target: { files: [hugeFile] }
      })

      expect(onFilesSelected).not.toHaveBeenCalled()
      expect(onFilesRejected).toHaveBeenCalledTimes(1)
      expect(onFilesRejected.mock.calls[0]?.[0]?.[0]?.reason).toContain('exceeding')
    })

    it('rejects zero-byte files through file input', () => {
      const onFilesSelected = vi.fn()
      const onFilesRejected = vi.fn()
      render(
        <UploadDropzone
          onFilesSelected={onFilesSelected}
          onFilesRejected={onFilesRejected}
        />
      )

      const input = screen.getByTestId('dropzone-file-input')
      const emptyFile = new File([], 'empty.jpg', { type: 'image/jpeg' })

      fireEvent.change(input, {
        target: { files: [emptyFile] }
      })

      expect(onFilesSelected).not.toHaveBeenCalled()
      expect(onFilesRejected).toHaveBeenCalledTimes(1)
      expect(onFilesRejected.mock.calls[0]?.[0]?.[0]?.reason).toContain('empty (0 bytes)')
    })

    it('handles dragover and dragleave visual state transitions', () => {
      const onFilesSelected = vi.fn()
      render(<UploadDropzone onFilesSelected={onFilesSelected} />)

      const dropzone = screen.getByRole('button')
      fireEvent.dragOver(dropzone)
      expect(screen.getByText(/drop event photos to add/i)).toBeDefined()

      fireEvent.dragLeave(dropzone)
      expect(screen.getByText(/drag & drop event photos here/i)).toBeDefined()
    })

    it('ignores drops and file inputs when disabled', () => {
      const onFilesSelected = vi.fn()
      render(<UploadDropzone onFilesSelected={onFilesSelected} disabled={true} />)

      const input = screen.getByTestId('dropzone-file-input')
      const file = new File(['content'], 'test.png', { type: 'image/png' })

      fireEvent.change(input, {
        target: { files: [file] }
      })

      expect(onFilesSelected).not.toHaveBeenCalled()
    })
  })
})
