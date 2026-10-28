import { describe, it, expect } from 'vitest'
import {
  getOriginalPath,
  getThumbnailPath,
  getSelfiePath,
  STORAGE_BUCKETS
} from '../lib/storage'

describe('Storage Path Conventions & Constraints (Day 8 / C-SEC-04)', () => {
  it('formats original photo storage paths correctly', () => {
    const eventId = '11111111-2222-3333-4444-555555555555'
    const photoId = 'aaaa-bbbb-cccc-dddd'
    expect(getOriginalPath(eventId, photoId, 'JPG')).toBe(
      `${eventId}/${photoId}.jpg`
    )
    expect(getOriginalPath(eventId, photoId, '.png')).toBe(
      `${eventId}/${photoId}.png`
    )
  })

  it('formats thumbnail storage paths with webp extension', () => {
    const eventId = '11111111-2222-3333-4444-555555555555'
    const photoId = 'aaaa-bbbb-cccc-dddd'
    expect(getThumbnailPath(eventId, photoId)).toBe(`${eventId}/${photoId}.webp`)
  })

  it('formats selfie storage paths with event and user hierarchy', () => {
    const eventId = '11111111-2222-3333-4444-555555555555'
    const userId = 'uuuu-vvvv-wwww-xxxx'
    expect(getSelfiePath(eventId, userId, 1)).toBe(
      `${eventId}/${userId}/1.jpg`
    )
    expect(getSelfiePath(eventId, userId, 3)).toBe(
      `${eventId}/${userId}/3.jpg`
    )
  })

  it('defines the three private storage buckets', () => {
    expect(STORAGE_BUCKETS.ORIGINALS).toBe('originals')
    expect(STORAGE_BUCKETS.THUMBS).toBe('thumbs')
    expect(STORAGE_BUCKETS.SELFIES).toBe('selfies')
  })
})
