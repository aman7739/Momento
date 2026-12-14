// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { extractDriveFolderId, enqueueDriveImport, getDriveProxyDownloadUrl } from '../lib/drive'
import { getPhotoDownloadUrl, triggerBrowserDownload } from '../lib/gallery'
import { supabase } from '../lib/supabase'
import { Upload } from '../pages/Upload'

vi.mock('../lib/supabase', () => ({
  supabase: {
    rpc: vi.fn(),
    from: vi.fn(),
    auth: {
      getSession: vi.fn()
    },
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: vi.fn()
      }))
    }
  }
}))

const mockFetchEvent = vi.fn()

vi.mock('../hooks/useEvent', () => ({
  useEvent: () => ({
    currentEvent: {
      id: 'evt-1',
      owner_id: 'owner-1',
      name: 'Drive Test Event',
      event_date: '2026-12-11',
      code_expires_at: null,
      status: 'active',
      expires_at: null,
      created_at: '2026-12-11T00:00:00Z'
    },
    loading: false,
    error: null,
    fetchEvent: mockFetchEvent
  })
}))

describe('Google Drive Folder Linking & Authenticated Proxy Downloads (ADR-009)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('extractDriveFolderId & SSRF defense', () => {
    it('extracts folder IDs from standard Google Drive folder links', () => {
      expect(
        extractDriveFolderId(
          'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing'
        )
      ).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz')

      expect(
        extractDriveFolderId(
          'https://drive.google.com/drive/u/1/folders/1XyZ9876543210AbCdEf'
        )
      ).toBe('1XyZ9876543210AbCdEf')

      expect(
        extractDriveFolderId('https://drive.google.com/open?id=1OpenFolderId123456')
      ).toBe('1OpenFolderId123456')
    })

    it('rejects HTTP, non-Drive domains, SSRF metadata IPs, and single-file links', () => {
      expect(
        extractDriveFolderId('http://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz')
      ).toBeNull()
      expect(extractDriveFolderId('https://169.254.169.254/latest/meta-data/')).toBeNull()
      expect(
        extractDriveFolderId('https://evil.example.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz')
      ).toBeNull()
      expect(
        extractDriveFolderId('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view')
      ).toBeNull()
      expect(extractDriveFolderId('')).toBeNull()
    })
  })

  describe('enqueueDriveImport', () => {
    it('calls enqueue_drive_import RPC with include_subfolders=false by default', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          success: true,
          import_id: 'imp-1',
          job_id: 'job-1',
          event_id: 'evt-1',
          folder_id: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
          include_subfolders: false,
          status: 'queued'
        },
        error: null
      } as never)

      const { result, error } = await enqueueDriveImport(
        'evt-1',
        'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing'
      )

      expect(error).toBeNull()
      expect(result?.folder_id).toBe('1AbCdEfGhIjKlMnOpQrStUvWxYz')
      expect(supabase.rpc).toHaveBeenCalledWith('enqueue_drive_import', {
        p_event_id: 'evt-1',
        p_drive_url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz?usp=sharing',
        p_include_subfolders: false
      })
    })

    it('blocks invalid URLs before invoking RPC', async () => {
      const { result, error } = await enqueueDriveImport('evt-1', 'https://example.com/photos')
      expect(result).toBeNull()
      expect(error?.message).toContain('valid Google Drive folder URL')
      expect(supabase.rpc).not.toHaveBeenCalled()
    })
  })

  describe('Authenticated Server-Side Download Proxy & C-SEC-01', () => {
    it('returns authenticated Edge proxy URL for gdrive photos without touching originals bucket', async () => {
      vi.mocked(supabase.rpc).mockResolvedValueOnce({
        data: {
          photo_id: 'photo-drive-1',
          event_id: 'evt-1',
          storage_path: null,
          source_type: 'gdrive',
          external_filename: 'Wedding_4021.JPG',
          external_mime_type: 'image/jpeg',
          allowed: true
        },
        error: null
      } as never)

      const { data, error } = await getPhotoDownloadUrl('photo-drive-1')

      expect(error).toBeNull()
      expect(data?.source_type).toBe('gdrive')
      expect(data?.requires_auth_header).toBe(true)
      expect(data?.filename).toBe('Wedding_4021.JPG')
      expect(data?.original_url).toBe(getDriveProxyDownloadUrl('photo-drive-1'))
      expect(supabase.storage.from).not.toHaveBeenCalled()
    })

    it('surfaces clear unavailable message when Drive original returns 410 DRIVE_ORIGINAL_UNAVAILABLE', async () => {
      vi.mocked(supabase.auth.getSession).mockResolvedValueOnce({
        data: { session: { access_token: 'jwt-guest-token' } }
      } as never)

      const origCreateObjectURL = URL.createObjectURL
      const origRevokeObjectURL = URL.revokeObjectURL
      URL.createObjectURL = vi.fn(() => 'blob:mock-url')
      URL.revokeObjectURL = vi.fn()

      const fetchMock = vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 410,
        json: async () => ({
          error_code: 'DRIVE_ORIGINAL_UNAVAILABLE',
          message: 'Original file is no longer accessible on Google Drive.'
        })
      })
      vi.stubGlobal('fetch', fetchMock)

      try {
        await expect(
          triggerBrowserDownload('https://example.supabase.co/functions/v1/download-drive-photo?photo_id=p1', 'Wedding.jpg', {
            requiresAuthHeader: true,
            requireImageResponse: true
          })
        ).rejects.toThrow('Original file is no longer accessible on Google Drive.')

        expect(fetchMock).toHaveBeenCalledWith(
          'https://example.supabase.co/functions/v1/download-drive-photo?photo_id=p1',
          { headers: { Authorization: 'Bearer jwt-guest-token' } }
        )
      } finally {
        URL.createObjectURL = origCreateObjectURL
        URL.revokeObjectURL = origRevokeObjectURL
        vi.unstubAllGlobals()
      }
    })

    it('rejects non-image HTML/JSON responses on authenticated proxy downloads and supports valid Blob downloads', async () => {
      const origCreateObjectURL = URL.createObjectURL
      const origRevokeObjectURL = URL.revokeObjectURL
      URL.createObjectURL = vi.fn(() => 'blob:mock-url')
      URL.revokeObjectURL = vi.fn()

      const fetchMock = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: { get: () => 'text/html; charset=utf-8' },
          blob: async () => new Blob(['<html>error</html>'], { type: 'text/html' })
        })
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          headers: { get: () => 'image/jpeg' },
          blob: async () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'image/jpeg' })
        })
      vi.stubGlobal('fetch', fetchMock)

      try {
        await expect(
          triggerBrowserDownload('https://example.supabase.co/functions/v1/download-drive-photo?photo_id=p1', 'Wedding.jpg', {
            requiresAuthHeader: true,
            authToken: 'jwt-guest-token',
            requireImageResponse: true
          })
        ).rejects.toThrow('non-image content')

        await expect(
          triggerBrowserDownload('https://example.supabase.co/functions/v1/download-drive-photo?photo_id=p2', 'Wedding_Full.jpg', {
            requiresAuthHeader: true,
            authToken: 'jwt-guest-token',
            requireImageResponse: true
          })
        ).resolves.toBeUndefined()
        expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
      } finally {
        URL.createObjectURL = origCreateObjectURL
        URL.revokeObjectURL = origRevokeObjectURL
        vi.unstubAllGlobals()
      }
    })

    it('never references VITE_GOOGLE_DRIVE_API_KEY anywhere in frontend source (C-SEC-01)', () => {
      const srcRoot = path.resolve(__dirname, '..')
      const scanDir = (dir: string): string[] => {
        const hits: string[] = []
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name)
          if (entry.isDirectory()) {
            hits.push(...scanDir(full))
          } else if (/\.(ts|tsx)$/.test(entry.name) && !full.endsWith('drive_import.test.tsx')) {
            const content = fs.readFileSync(full, 'utf8')
            if (content.includes('VITE_GOOGLE_DRIVE_API_KEY')) {
              hits.push(full)
            }
          }
        }
        return hits
      }
      expect(scanDir(srcRoot)).toEqual([])
    })
  })

  describe('Upload.tsx Google Drive Link UI', () => {
    it('switches to Google Drive Link tab, defaults subfolders to OFF, and shows 5-bucket counts', async () => {
      const mockOrder = vi.fn().mockReturnValue({
        limit: vi.fn().mockResolvedValue({
          data: [
            {
              id: 'imp-ui-1',
              event_id: 'evt-1',
              folder_id: '1AbCdEfGhIjKlMnOpQrStUvWxYz',
              folder_url: 'https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz',
              include_subfolders: false,
              status: 'done',
              total_found: 15,
              processed_count: 10,
              already_imported_count: 2,
              unsupported_format_count: 1,
              oversized_count: 1,
              failed_count: 1,
              skipped_files: [
                {
                  name: 'Big_Panorama.png',
                  reason: 'Exceeded 50 MB limit (62.4 MB)',
                  category: 'oversized'
                }
              ],
              error: null,
              job_id: 'job-1',
              created_at: '2026-12-11T10:00:00Z',
              updated_at: '2026-12-11T10:05:00Z'
            }
          ],
          error: null
        })
      })
      const mockEq = vi.fn().mockReturnValue({ order: mockOrder })
      const mockSelect = vi.fn().mockReturnValue({ eq: mockEq })
      vi.mocked(supabase.from).mockReturnValue({ select: mockSelect } as never)

      render(
        <MemoryRouter initialEntries={['/events/evt-1/upload']}>
          <Routes>
            <Route path="/events/:id/upload" element={<Upload />} />
          </Routes>
        </MemoryRouter>
      )

      const driveTab = screen.getByRole('tab', { name: /Google Drive Link/i })
      fireEvent.click(driveTab)

      const subfoldersCheckbox = screen.getByLabelText(/Include nested subfolders/i) as HTMLInputElement
      expect(subfoldersCheckbox.checked).toBe(false)

      await waitFor(() => {
        expect(screen.getByTestId('drive-import-card-imp-ui-1')).toBeTruthy()
      })

      expect(screen.getByText('Already imported')).toBeTruthy()
      expect(screen.getByText('Unsupported')).toBeTruthy()
      expect(screen.getByText('Over 50 MB')).toBeTruthy()
      expect(screen.getByText('Big_Panorama.png')).toBeTruthy()

      const doneEventLink = screen.getByRole('link', { name: /DONE.*View Event/i })
      expect(doneEventLink.getAttribute('href')).toBe('/events/evt-1')

      const callsBeforeRefresh = mockSelect.mock.calls.length
      const refreshBtn = screen.getByRole('button', { name: /Refresh/i })
      fireEvent.click(refreshBtn)
      await waitFor(() => {
        expect(screen.getByText(/Updated /i)).toBeTruthy()
      })
      expect(mockSelect.mock.calls.length).toBe(callsBeforeRefresh + 1)
    })

    it('preserves original HEIC and Camera RAW file extensions on local upload downloads', async () => {
      vi.mocked(supabase.rpc).mockResolvedValue({
        data: {
          allowed: true,
          source_type: 'upload',
          storage_path: 'originals/evt-1/p-raw-1.cr2'
        },
        error: null
      } as never)

      const mockCreateSignedUrl = vi.fn().mockResolvedValue({
        data: { signedUrl: 'https://storage.example.supabase.co/signed-raw' },
        error: null
      })
      vi.mocked(supabase.storage.from).mockReturnValue({
        createSignedUrl: mockCreateSignedUrl
      } as never)

      const { data, error } = await getPhotoDownloadUrl('p-raw-1')
      expect(error).toBeNull()
      expect(data?.filename).toBe('momento_p-raw-1.cr2')
      expect(data?.original_url).toBe('https://storage.example.supabase.co/signed-raw')
    })
  })
})
