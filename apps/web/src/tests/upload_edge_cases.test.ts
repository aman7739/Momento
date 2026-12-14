import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  isSupportedImageExtension,
  inferImageContentType,
  uploadToSignedUrl,
  getBatchSignedUploadUrls,
  SUPPORTED_IMAGE_EXTENSIONS
} from '../lib/upload'

describe('Upload Edge Cases & Failure Recovery (Day 13 / FAILURE.md / C-SEC-04 / C-PERF-01)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  describe('Non-Images & Invalid Format Handling', () => {
    it('supports canonical web images, iPhone HEIC/HEIF, and Camera RAW formats', () => {
      expect(SUPPORTED_IMAGE_EXTENSIONS).toEqual([
        'jpg',
        'jpeg',
        'png',
        'webp',
        'heic',
        'heif',
        'cr2',
        'cr3',
        'nef',
        'arw',
        'dng',
        'raf',
        'orf',
        'rw2',
        'pef',
        'srw'
      ])
      expect(isSupportedImageExtension('ceremony.jpg')).toBe(true)
      expect(isSupportedImageExtension('portrait.jpeg')).toBe(true)
      expect(isSupportedImageExtension('stage.png')).toBe(true)
      expect(isSupportedImageExtension('banner.webp')).toBe(true)
      expect(isSupportedImageExtension('iphone.heic')).toBe(true)
      expect(isSupportedImageExtension('iphone.heif')).toBe(true)
      expect(isSupportedImageExtension('canon.CR2')).toBe(true)
      expect(isSupportedImageExtension('canon.CR3')).toBe(true)
      expect(isSupportedImageExtension('nikon.NEF')).toBe(true)
      expect(isSupportedImageExtension('sony.ARW')).toBe(true)
      expect(isSupportedImageExtension('raw.DNG')).toBe(true)
    })

    it('infers canonical MIME types for HEIC and Camera RAW when browser File.type is empty', () => {
      const cr2 = new File(['raw'], 'IMG_001.CR2', { type: '' })
      const heic = new File(['heic'], 'IMG_002.heic', { type: 'application/octet-stream' })
      const nef = new File(['nef'], 'DSC_003.NEF', { type: 'image/tiff' })

      expect(inferImageContentType(cr2)).toBe('image/x-canon-cr2')
      expect(inferImageContentType(heic)).toBe('image/heic')
      expect(inferImageContentType(nef)).toBe('image/x-nikon-nef')
    })

    it('handles uppercase and mixed-case valid extensions', () => {
      expect(isSupportedImageExtension('DSC001.JPG')).toBe(true)
      expect(isSupportedImageExtension('IMAGE.PNG')).toBe(true)
      expect(isSupportedImageExtension('GALA.JPEG')).toBe(true)
      expect(isSupportedImageExtension('photo.WebP')).toBe(true)
    })

    it('rejects executable and document formats', () => {
      expect(isSupportedImageExtension('payload.exe')).toBe(false)
      expect(isSupportedImageExtension('document.pdf')).toBe(false)
      expect(isSupportedImageExtension('archive.zip')).toBe(false)
      expect(isSupportedImageExtension('notes.txt')).toBe(false)
      expect(isSupportedImageExtension('script.sh')).toBe(false)
    })

    it('rejects vector graphics and video formats not permitted in raster pipeline', () => {
      expect(isSupportedImageExtension('vector.svg')).toBe(false)
      expect(isSupportedImageExtension('video.mp4')).toBe(false)
      expect(isSupportedImageExtension('clip.mov')).toBe(false)
      expect(isSupportedImageExtension('anim.gif')).toBe(false)
    })

    it('rejects files without extensions or malformed paths', () => {
      expect(isSupportedImageExtension('noextension')).toBe(false)
      expect(isSupportedImageExtension('')).toBe(false)
      expect(isSupportedImageExtension('.')).toBe(false)
      expect(isSupportedImageExtension('hidden.')).toBe(false)
    })
  })

  describe('File Size Boundaries (Zero-Byte & Huge Files)', () => {
    it('rejects zero-byte files (0 bytes) before upload', async () => {
      const emptyFile = new File([], 'empty.jpg', { type: 'image/jpeg' })
      expect(emptyFile.size).toBe(0)

      const { success, error } = await uploadToSignedUrl('https://example.com/upload', emptyFile)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Cannot upload an empty file (0 bytes)')
    })

    it('rejects files exceeding 50MB (52,428,800 bytes cap per C-SEC-04)', async () => {
      const hugeBlob = new Blob(['x'.repeat(100)], { type: 'image/jpeg' })
      // Override size property to simulate > 50MB
      Object.defineProperty(hugeBlob, 'size', { value: 52428801, writable: false })

      const { success, error } = await uploadToSignedUrl('https://example.com/upload', hugeBlob)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('File exceeds maximum upload size of 50MB')
    })

    it('rejects missing signed URL parameter', async () => {
      const validFile = new File(['content'], 'valid.jpg', { type: 'image/jpeg' })
      const { success, error } = await uploadToSignedUrl('', validFile)
      expect(success).toBe(false)
      expect(error?.message).toContain('Signed upload URL is required')
    })
  })

  describe('Network Drops, Failures & Expired URLs (XHR Simulations)', () => {
    it('handles network disconnection / drop during upload', async () => {
      const validFile = new File(['image-bytes-data'], 'photo.jpg', { type: 'image/jpeg' })

      // Mock XMLHttpRequest to trigger onerror
      const mockXHR = {
        open: vi.fn(),
        setRequestHeader: vi.fn(),
        send: vi.fn(function (this: any) {
          setTimeout(() => {
            if (this.onerror) this.onerror()
          }, 0)
        }),
        upload: {}
      }
      vi.stubGlobal('XMLHttpRequest', vi.fn(() => mockXHR))

      const { success, error } = await uploadToSignedUrl('https://storage.test/upload', validFile)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Network error: connection lost or interrupted during upload')

      vi.unstubAllGlobals()
    })

    it('handles request timeout due to poor network connectivity', async () => {
      const validFile = new File(['image-bytes-data'], 'photo.jpg', { type: 'image/jpeg' })

      const mockXHR = {
        open: vi.fn(),
        setRequestHeader: vi.fn(),
        send: vi.fn(function (this: any) {
          setTimeout(() => {
            if (this.ontimeout) this.ontimeout()
          }, 0)
        }),
        upload: {}
      }
      vi.stubGlobal('XMLHttpRequest', vi.fn(() => mockXHR))

      const { success, error } = await uploadToSignedUrl('https://storage.test/upload', validFile, 'image/jpeg', undefined, 1000)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Upload timed out due to poor network connectivity')

      vi.unstubAllGlobals()
    })

    it('detects and reports expired signed upload URLs (HTTP 403)', async () => {
      const validFile = new File(['image-bytes-data'], 'photo.jpg', { type: 'image/jpeg' })

      const mockXHR = {
        open: vi.fn(),
        setRequestHeader: vi.fn(),
        status: 403,
        statusText: 'Forbidden',
        send: vi.fn(function (this: any) {
          setTimeout(() => {
            if (this.onload) this.onload()
          }, 0)
        }),
        upload: {}
      }
      vi.stubGlobal('XMLHttpRequest', vi.fn(() => mockXHR))

      const { success, error } = await uploadToSignedUrl('https://storage.test/upload-expired', validFile)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Upload failed: signed upload URL has expired or is invalid (HTTP 403)')

      vi.unstubAllGlobals()
    })

    it('reports server errors (HTTP 500 / 503)', async () => {
      const validFile = new File(['image-bytes-data'], 'photo.jpg', { type: 'image/jpeg' })

      const mockXHR = {
        open: vi.fn(),
        setRequestHeader: vi.fn(),
        status: 503,
        statusText: 'Service Unavailable',
        send: vi.fn(function (this: any) {
          setTimeout(() => {
            if (this.onload) this.onload()
          }, 0)
        }),
        upload: {}
      }
      vi.stubGlobal('XMLHttpRequest', vi.fn(() => mockXHR))

      const { success, error } = await uploadToSignedUrl('https://storage.test/upload-error', validFile)
      expect(success).toBe(false)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Upload failed with status 503: Service Unavailable')

      vi.unstubAllGlobals()
    })
  })

  describe('Batch Cap & Boundary Protections', () => {
    it('enforces maximum 500 files per signed URL batch request', async () => {
      const filenames = Array.from({ length: 501 }, (_, i) => `photo_${i}.jpg`)
      const { urls, error } = await getBatchSignedUploadUrls('event-123', filenames)

      expect(urls).toHaveLength(0)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Batch size exceeds maximum limit of 500 files')
    })

    it('rejects empty filenames array', async () => {
      const { urls, error } = await getBatchSignedUploadUrls('event-123', [])

      expect(urls).toHaveLength(0)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Filenames array cannot be empty')
    })

    it('rejects batch if any file in the batch has an unsupported extension', async () => {
      const filenames = ['valid_1.jpg', 'valid_2.png', 'malicious.exe', 'valid_3.webp']
      const { urls, error } = await getBatchSignedUploadUrls('event-123', filenames)

      expect(urls).toHaveLength(0)
      expect(error).toBeDefined()
      expect(error?.message).toContain('Unsupported file extension for "malicious.exe"')
    })
  })
})
