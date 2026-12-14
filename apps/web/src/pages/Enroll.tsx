import React, { useState, useEffect, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Camera,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  UploadCloud,
  X,
  Images,
  Calendar,
  Layers,
  Clock,
  ShieldCheck
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'
import { ProgressBar } from '../components/ProgressBar'
import { ConsentNotice } from '../components/ConsentNotice'
import { SelfieGuide } from '../components/SelfieGuide'
import { WorkerWakeNotice } from '../components/WorkerWakeNotice'
import { useMembership } from '../hooks/useMembership'
import { useEnrollment } from '../hooks/useEnrollment'
import { useQueuedWakeNotice } from '../hooks/useQueuedWakeNotice'
import {
  validateSelfieFile,
  MIN_SELFIES,
  MAX_SELFIES,
  DEFAULT_NOTICE_VERSION
} from '../lib/enrollment'

interface SelfiePreviewTileProps {
  file: File
  index: number
  submitting: boolean
  onRemove: (idx: number) => void
}

const SelfiePreviewTile: React.FC<SelfiePreviewTileProps> = ({
  file,
  index,
  submitting,
  onRemove
}) => {
  const [previewFailed, setPreviewFailed] = useState(false)
  const previewUrl = useMemo(() => {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(file)
    }
    return ''
  }, [file])

  useEffect(() => {
    return () => {
      if (previewUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  return (
    <div className="relative aspect-square rounded-xl overflow-hidden border border-border group bg-surface-2 shadow-sm">
      {previewFailed || !previewUrl ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-surface-2">
          <Camera className="w-5 h-5 text-accent mb-1" />
          <span className="font-mono text-[10px] text-text-secondary truncate w-full px-1">
            {file.name}
          </span>
        </div>
      ) : (
        <img
          src={previewUrl}
          alt={`Selfie preview ${index + 1}`}
          onError={() => setPreviewFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
      {!submitting && (
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-danger transition-colors"
          aria-label={`Remove selfie ${index + 1}`}
        >
          <X className="w-3 h-3" />
        </button>
      )}
      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 font-mono text-[9px] text-white">
        #{index + 1}
      </span>
    </div>
  )
}

export const Enroll: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const urlEventId = searchParams.get('event_id') || searchParams.get('eventId') || ''

  const { myMemberships, fetchMyMemberships, loading: loadingMemberships } = useMembership()
  const {
    enroll,
    checkStatus,
    submitting,
    uploadProgress,
    enrollmentStatus,
    error: enrollmentError
  } = useEnrollment()

  const [selectedEventId, setSelectedEventId] = useState<string>(urlEventId)
  const [consented, setConsented] = useState(false)
  const [selfies, setSelfies] = useState<File[]>([])
  const [fileValidationErrors, setFileValidationErrors] = useState<string[]>([])
  const [submittedResult, setSubmittedResult] = useState<{
    enrollmentId: string
    eventId: string
    selfieCount: number
    noticeVersion: string
  } | null>(null)

  // Fetch guest's joined events on mount
  useEffect(() => {
    fetchMyMemberships()
  }, [fetchMyMemberships])

  // Active event memberships
  const activeMemberships = useMemo(
    () => myMemberships.filter((m) => m.status === 'active'),
    [myMemberships]
  )

  // Auto-select event if not specified in URL or if only 1 active event exists
  useEffect(() => {
    if (urlEventId) {
      setSelectedEventId(urlEventId)
    } else if (activeMemberships.length === 1 && activeMemberships[0]?.event_id) {
      setSelectedEventId(activeMemberships[0].event_id)
    }
  }, [urlEventId, activeMemberships])

  // Check enrollment status when selectedEventId changes
  useEffect(() => {
    if (selectedEventId) {
      checkStatus(selectedEventId).then((data) => {
        if (data?.has_consent) {
          setConsented(true)
        }
      })
    }
  }, [selectedEventId, checkStatus])

  // Poll enrollment status while queued/processing after submission
  useEffect(() => {
    if (!submittedResult) return
    if (enrollmentStatus === 'complete' || enrollmentStatus === 'failed') return

    const timer = window.setInterval(() => {
      checkStatus(submittedResult.eventId)
    }, 3000)

    return () => {
      window.clearInterval(timer)
    }
  }, [submittedResult, enrollmentStatus, checkStatus])

  const isEnrollmentWaitingForWorker =
    Boolean(submittedResult) &&
    (enrollmentStatus === 'none' || enrollmentStatus === 'pending')
  const showWorkerWakeNotice = useQueuedWakeNotice(isEnrollmentWaitingForWorker)

  const handleEventChange = (eventId: string) => {
    setSelectedEventId(eventId)
    setSearchParams(eventId ? { event_id: eventId } : {})
    setSubmittedResult(null)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return

    const incoming = Array.from(e.target.files)
    const validFiles: File[] = []
    const newErrors: string[] = []

    for (const file of incoming) {
      const validation = validateSelfieFile(file)
      if (validation.valid) {
        validFiles.push(file)
      } else if (validation.error) {
        newErrors.push(validation.error)
      }
    }

    if (newErrors.length > 0) {
      setFileValidationErrors(newErrors)
    } else {
      setFileValidationErrors([])
    }

    setSelfies((prev) => {
      const combined = [...prev, ...validFiles]
      if (combined.length > MAX_SELFIES) {
        return combined.slice(0, MAX_SELFIES)
      }
      return combined
    })

    e.target.value = ''
  }

  const removeSelfie = (index: number) => {
    setSelfies((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedEventId) {
      setFileValidationErrors(['Please select an event for selfie enrollment.'])
      return
    }

    if (!consented) {
      setFileValidationErrors([
        'Explicit DPDP consent is legally required before biometric processing can begin (C-PRIV-01).'
      ])
      return
    }

    if (selfies.length < MIN_SELFIES) {
      setFileValidationErrors([
        `Please upload at least ${MIN_SELFIES} reference selfies (currently ${selfies.length}) for accurate ArcFace vector generation.`
      ])
      return
    }

    setFileValidationErrors([])

    const { result, error } = await enroll(
      selectedEventId,
      selfies,
      DEFAULT_NOTICE_VERSION
    )

    if (result && !error) {
      setSubmittedResult({
        enrollmentId: result.enrollment_id,
        eventId: result.event_id || selectedEventId,
        selfieCount: result.selfie_count,
        noticeVersion: result.notice_version
      })
    }
  }

  // Submitted / Success Confirmation View
  if (submittedResult) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 reveal-up">
        <Card className="bg-surface border-border p-8 text-center">
          <div className="w-12 h-12 rounded-xl bg-success/10 border border-success/25 text-success flex items-center justify-center mx-auto mb-5">
            <CheckCircle2 className="w-6 h-6" strokeWidth={1.5} />
          </div>

          <Badge
            variant={
              enrollmentStatus === 'failed'
                ? 'destructive'
                : enrollmentStatus === 'complete'
                ? 'success'
                : 'amber'
            }
            className="mb-3"
          >
            {enrollmentStatus === 'complete'
              ? 'Enrollment complete'
              : enrollmentStatus === 'failed'
              ? 'Enrollment failed'
              : 'Enrollment queued'}
          </Badge>

          <h2 className="text-2xl font-medium text-text-primary mb-2">
            Selfie Enrollment Registered
          </h2>
          <p className="text-sm text-text-secondary mb-6 leading-relaxed max-w-md mx-auto">
            Your {submittedResult.selfieCount} reference selfies have been received. The background worker is generating 512-dimensional ArcFace embeddings and matching your face against event photos.
          </p>

          {showWorkerWakeNotice && (
            <WorkerWakeNotice
              className="mb-6"
              message="Waking up (~1–2 min) — your selfies are queued and face matching will start automatically once the worker is ready."
            />
          )}

          <div className="p-4 rounded-xl bg-surface-2 border border-border text-xs text-text-secondary mb-8 text-left space-y-2.5 tabular-figures">
            <div className="flex items-center justify-between">
              <span>Enrollment ID:</span>
              <span className="font-mono text-text-primary">
                {submittedResult.enrollmentId.substring(0, 13)}…
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Event reference:</span>
              <span className="font-mono text-text-primary">
                {submittedResult.eventId.substring(0, 13)}…
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>DPDP notice version:</span>
              <span className="font-mono text-accent">
                v{submittedResult.noticeVersion}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Biometric model:</span>
              <span className="font-mono text-text-primary">
                InsightFace buffalo_l (512-dim)
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Raw selfie storage:</span>
              <span className="font-mono text-success">
                Purged post-vectorization (ADR-007)
              </span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <Button variant="amber" size="lg" className="w-full" asChild>
              <Link to={`/my-photos?event_id=${submittedResult.eventId}`}>
                <Images className="w-4 h-4 mr-2" strokeWidth={1.5} />
                Go to My Photo Stream
              </Link>
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
              onClick={() => {
                setSubmittedResult(null)
                setSelfies([])
              }}
            >
              Enroll Another Event
            </Button>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 md:py-14 reveal-up">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-2">
          <Badge variant="amber">DPDP consent onboarding</Badge>
          <span className="text-xs text-text-muted">&middot; Biometric enrollment</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-medium tracking-tight text-text-primary">
          Selfie Enrollment &amp; Matching Consent
        </h1>
        <p className="text-sm text-text-secondary mt-1.5 leading-relaxed">
          To find only the event photos you appear in, Momento generates a temporary mathematical representation of your facial landmarks using 512-dimensional vector embeddings.
        </p>
      </div>

      {/* Global / Validation Errors */}
      {(enrollmentError || fileValidationErrors.length > 0) && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="w-4 h-4" />
          <AlertTitle>Validation Notice</AlertTitle>
          <AlertDescription className="space-y-1">
            {enrollmentError && <p>{enrollmentError}</p>}
            {fileValidationErrors.map((msg, idx) => (
              <p key={idx}>{msg}</p>
            ))}
          </AlertDescription>
        </Alert>
      )}

      {/* Event Membership Selection */}
      <Card className="bg-surface border-border p-6 mb-8">
        <CardHeader className="p-0 mb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-accent" />
              <CardTitle className="text-sm sm:text-base">
                1. Select Approved Event
              </CardTitle>
            </div>
            {activeMemberships.length > 0 && (
              <Badge variant="secondary" className="text-[10px]">
                {activeMemberships.length} active {activeMemberships.length === 1 ? 'event' : 'events'}
              </Badge>
            )}
          </div>
          <CardDescription className="text-xs">
            Choose the event you wish to enroll for. Only events where your membership has been approved by the host are eligible.
          </CardDescription>
        </CardHeader>

        {loadingMemberships ? (
          <div className="flex items-center gap-2 py-4 text-xs text-text-muted">
            <Clock className="w-4 h-4 animate-spin text-accent" />
            Loading your approved event memberships…
          </div>
        ) : activeMemberships.length === 0 ? (
          <div className="p-4 rounded-xl bg-surface-2 border border-border/80 text-xs text-text-muted space-y-3">
            <p className="leading-relaxed">
              You do not have any approved event memberships yet. If you recently requested to join an event, please wait for the photographer to approve your access.
            </p>
            <Button variant="outline" size="sm" asChild>
              <Link to="/join">
                <ArrowRight className="w-3.5 h-3.5 mr-1" />
                Join an Event
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeMemberships.map((m) => {
              const isSelected = selectedEventId === m.event_id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleEventChange(m.event_id)}
                  className={`p-3.5 rounded-xl border text-left transition-[background-color,border-color,color] duration-150 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isSelected
                      ? 'bg-accent/10 border-accent text-text-primary shadow-sm'
                      : 'bg-surface-2 border-border/80 text-text-muted hover:border-border hover:text-text-primary'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-mono text-[11px] font-bold text-amber-400">
                      #{m.event_id.substring(0, 8)}…
                    </span>
                    <Badge variant={isSelected ? 'amber' : 'outline'} className="text-[9px]">
                      {isSelected ? 'Selected' : 'Active'}
                    </Badge>
                  </div>
                  <div className="text-xs font-semibold text-text-primary truncate">
                    {m.events?.name || `Event ${m.event_id.substring(0, 8)}`}
                  </div>
                  <div className="text-[10px] text-text-muted mt-0.5">
                    Approved access &bull; Ready for enrollment
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </Card>

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Step 2: DPDP Consent Notice */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-success" />
            <span className="text-sm font-bold text-text-primary">
              2. Privacy & Biometric Consent (C-PRIV-01 & C-PRIV-04)
            </span>
          </div>
          <ConsentNotice
            consented={consented}
            onConsentChange={setConsented}
            noticeVersion={DEFAULT_NOTICE_VERSION}
            disabled={submitting}
          />
        </div>

        {/* Step 3: Selfie Upload Section */}
        <Card className="bg-surface border-border p-6 sm:p-8">
          <CardHeader className="p-0 mb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-amber-400" />
                <CardTitle className="text-base sm:text-lg">
                  3. Upload 3 to 7 Reference Selfies
                </CardTitle>
              </div>
              <Badge
                variant={
                  selfies.length >= MIN_SELFIES
                    ? 'success'
                    : selfies.length > 0
                    ? 'warning'
                    : 'secondary'
                }
                className="font-mono"
              >
                {selfies.length} / {MAX_SELFIES} uploaded
              </Badge>
            </div>
            <CardDescription className="text-xs">
              Per C-PERF-02, at least 3 selfies are required to ensure high-confidence matching and eliminate false positives.
            </CardDescription>
          </CardHeader>

          {/* Guidance Cards */}
          <SelfieGuide />

          {/* Previews Grid */}
          {selfies.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-3 mb-6">
              {selfies.map((file, idx) => (
                <SelfiePreviewTile
                  key={`${file.name}-${file.size}-${idx}`}
                  file={file}
                  index={idx}
                  submitting={submitting}
                  onRemove={removeSelfie}
                />
              ))}
            </div>
          )}

          {/* Add Selfies Button */}
          {selfies.length < MAX_SELFIES && (
            <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-border hover:border-accent/60 bg-surface-2/40 hover:bg-surface-2/70 transition-colors cursor-pointer">
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif"
                onChange={handleFileChange}
                disabled={submitting}
                className="hidden"
              />
              <UploadCloud className="w-6 h-6 text-accent mb-2" />
              <span className="text-xs font-bold text-text-primary">
                Add Selfie Photos
              </span>
              <span className="text-[11px] text-text-muted mt-0.5">
                JPEG, PNG, WebP, HEIC &bull; Max 15 MB each &bull; Click to select files
              </span>
            </label>
          )}

          {/* File Bounds Status Bar */}
          <div className="mt-4 flex items-center justify-between text-[11px] text-text-muted">
            <span className="flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-accent" />
              Minimum: {MIN_SELFIES} &bull; Maximum: {MAX_SELFIES}
            </span>
            <span>
              {selfies.length < MIN_SELFIES
                ? `Need ${MIN_SELFIES - selfies.length} more`
                : 'Requirements met'}
            </span>
          </div>
        </Card>

        {/* Upload Progress Bar (during submission) */}
        {submitting && (
          <div className="p-4 rounded-xl bg-surface border border-border space-y-2">
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span className="font-medium text-text-primary">
                Uploading selfies to private vault & enqueuing job…
              </span>
              <span className="font-mono">
                {uploadProgress.current} / {uploadProgress.total} files ({uploadProgress.percentage}%)
              </span>
            </div>
            <ProgressBar
              progress={uploadProgress.percentage}
              status="uploading"
              size="md"
            />
          </div>
        )}

        {/* Submit Action */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
          <div className="text-xs text-text-muted">
            {!selectedEventId && 'Please select an event above.'}
            {selectedEventId && !consented && 'Consent agreement required to proceed.'}
            {selectedEventId && consented && selfies.length < MIN_SELFIES && (
              `Upload at least ${MIN_SELFIES} selfies (${selfies.length}/${MIN_SELFIES}).`
            )}
            {selectedEventId && consented && selfies.length >= MIN_SELFIES && (
              <span className="text-success flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Ready to submit enrollment
              </span>
            )}
          </div>

          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={submitting}
            disabled={
              submitting ||
              !selectedEventId ||
              !consented ||
              selfies.length < MIN_SELFIES
            }
            className="w-full sm:w-auto font-bold px-8 shadow-md"
          >
            Submit Consent & Enroll
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </form>
    </div>
  )
}
