import { useState, useCallback } from 'react'
import { useAuth } from './useAuth'
import {
  validateSelfieBatch,
  uploadSelfieFiles,
  recordConsentAndEnroll,
  getGuestEnrollmentStatus,
  DEFAULT_NOTICE_VERSION
} from '../lib/enrollment'
import type {
  ConsentAndEnrollResult,
  GuestEnrollmentStatusResult,
  EnrollmentStatus
} from '../types/database'

export interface UploadProgress {
  current: number
  total: number
  percentage: number
}

export function useEnrollment() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enrollmentStatus, setEnrollmentStatus] = useState<EnrollmentStatus | 'none'>('none')
  const [statusDetails, setStatusDetails] = useState<GuestEnrollmentStatusResult | null>(null)
  const [enrollmentResult, setEnrollmentResult] = useState<ConsentAndEnrollResult | null>(null)
  const [uploadProgress, setUploadProgress] = useState<UploadProgress>({
    current: 0,
    total: 0,
    percentage: 0
  })

  const checkStatus = useCallback(async (eventId: string) => {
    if (!eventId) return null
    setLoading(true)
    setError(null)
    try {
      const { data, error: statusErr } = await getGuestEnrollmentStatus(eventId)
      if (statusErr) throw statusErr
      if (data) {
        setStatusDetails(data)
        setEnrollmentStatus(data.status)
      }
      return data
    } catch (err: any) {
      const message = err.message || 'Failed to check enrollment status.'
      setError(message)
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  const enroll = useCallback(
    async (
      eventId: string,
      files: File[],
      noticeVersion = DEFAULT_NOTICE_VERSION
    ): Promise<{ result: ConsentAndEnrollResult | null; error: Error | null }> => {
      if (!user) {
        const err = new Error('You must be signed in to enroll.')
        setError(err.message)
        return { result: null, error: err }
      }

      if (!eventId) {
        const err = new Error('Event ID is required.')
        setError(err.message)
        return { result: null, error: err }
      }

      // 1. Client-side batch validation
      const validation = validateSelfieBatch(files)
      if (!validation.valid) {
        const err = new Error(validation.errors.join(' '))
        setError(err.message)
        return { result: null, error: err }
      }

      setSubmitting(true)
      setError(null)
      setUploadProgress({ current: 0, total: files.length, percentage: 0 })

      try {
        // 2. Storage upload to private selfies/ bucket
        const { paths, error: uploadErr } = await uploadSelfieFiles(
          eventId,
          user.id,
          files,
          (uploadedCount, total) => {
            setUploadProgress({
              current: uploadedCount,
              total,
              percentage: Math.round((uploadedCount / total) * 100)
            })
          }
        )

        if (uploadErr) throw uploadErr

        // 3. Atomically record consent & create enrollment + enqueue 'enroll' job
        const { data, error: enrollErr } = await recordConsentAndEnroll({
          eventId,
          noticeVersion,
          selfiePaths: paths
        })

        if (enrollErr) throw enrollErr
        if (!data) throw new Error('Enrollment response was empty.')

        setEnrollmentResult(data)
        setEnrollmentStatus(data.status)
        return { result: data, error: null }
      } catch (err: any) {
        const message = err.message || 'Failed to complete selfie enrollment.'
        setError(message)
        return { result: null, error: err instanceof Error ? err : new Error(message) }
      } finally {
        setSubmitting(false)
      }
    },
    [user]
  )

  return {
    loading,
    submitting,
    error,
    enrollmentStatus,
    statusDetails,
    enrollmentResult,
    uploadProgress,
    checkStatus,
    enroll
  }
}
