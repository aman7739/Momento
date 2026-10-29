import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Camera,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  UploadCloud,
  X,
  Sparkles
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription } from '../components/ui/card'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'

export const Enroll: React.FC = () => {
  const [consented, setConsented] = useState(false)
  const [selfies, setSelfies] = useState<File[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selected = Array.from(e.target.files)
      const valid = selected.filter((f) =>
        ['image/jpeg', 'image/png', 'image/webp'].includes(f.type)
      )
      setSelfies((prev) => [...prev, ...valid].slice(0, 7))
      e.target.value = ''
    }
  }

  const removeSelfie = (index: number) => {
    setSelfies((prev) => prev.filter((_, i) => i !== index))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!consented) {
      setErrorMessage('Explicit consent is required to proceed with biometric matching.')
      return
    }
    if (selfies.length < 3) {
      setErrorMessage('Please upload at least 3 selfies for accurate facial vector matching.')
      return
    }

    setErrorMessage(null)
    setIsSubmitting(true)

    // Simulate enrollment pipeline processing
    setTimeout(() => {
      setIsSubmitting(false)
      setSubmitted(true)
    }, 1200)
  }

  if (submitted) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <Card className="bg-surface border-border p-8 text-center shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-success/15 border border-success/30 text-success flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <h2 className="text-2xl font-extrabold text-text-primary mb-2">
            Enrollment Complete!
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mb-6 leading-relaxed max-w-sm mx-auto">
            Your 512-dimensional facial embedding has been registered. Source selfies have been securely deleted per DPDP data protection rules.
          </p>

          <div className="p-4 rounded-xl bg-surface-2 border border-border/80 text-xs text-text-muted mb-8 text-left space-y-2">
            <div className="flex items-center justify-between">
              <span>Embedding model:</span>
              <span className="font-mono text-amber-400 font-bold">InsightFace buffalo_l</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Biometric storage:</span>
              <span className="font-mono text-success font-bold">Encrypted Vector Space</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Raw selfie status:</span>
              <span className="font-mono text-text-primary font-bold">Purged from disk</span>
            </div>
          </div>

          <Button variant="amber" size="lg" className="w-full font-bold" asChild>
            <Link to="/my-photos">
              <Sparkles className="w-4 h-4 mr-2" />
              Open My Private Photo Stream
            </Link>
          </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-14">
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-1">
          <Badge variant="amber">DPDP COMPLIANT ONBOARDING</Badge>
        </div>
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-text-primary">
          Selfie Enrollment & Matching Consent
        </h1>
        <p className="text-xs sm:text-sm text-text-muted mt-1 leading-relaxed">
          To find only the event photos you appear in, FaceFind generates a temporary mathematical representation of your facial landmarks.
        </p>
      </div>

      {errorMessage && (
        <Alert variant="destructive" className="mb-6">
          <AlertCircle className="w-4 h-4" />
          <AlertTitle>Validation Notice</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Consent Section */}
        <Card className="bg-surface border-border p-6 sm:p-8">
          <CardHeader className="p-0 mb-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-success" />
              <CardTitle className="text-base sm:text-lg">
                Notice & Consent Agreement (v1.0)
              </CardTitle>
            </div>
            <CardDescription>
              In accordance with Digital Personal Data Protection standards, we collect biometric data solely with your explicit consent.
            </CardDescription>
          </CardHeader>

          <div className="p-4 rounded-xl bg-surface-2 border border-border/80 text-xs text-text-muted space-y-2 mb-6 leading-relaxed">
            <p>
              &bull; <strong>Purpose:</strong> Your selfies are used exclusively to match you in photos from the approved event.
            </p>
            <p>
              &bull; <strong>Storage & Deletion:</strong> Your original selfie images are deleted immediately after generating 512-dimensional vector embeddings.
            </p>
            <p>
              &bull; <strong>Right to Withdraw:</strong> You may revoke consent at any time, which permanently purges your vector embeddings and matched associations.
            </p>
          </div>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={consented}
              onChange={(e) => setConsented(e.target.checked)}
              className="mt-1 w-4 h-4 rounded border-border text-accent focus:ring-accent accent-accent cursor-pointer"
            />
            <span className="text-xs text-text-primary leading-normal font-medium">
              I give explicit, informed consent for FaceFind to process my selfies for automated event photo discovery. I understand my raw photos are not stored.
            </span>
          </label>
        </Card>

        {/* Selfie Upload Section */}
        <Card className="bg-surface border-border p-6 sm:p-8">
          <CardHeader className="p-0 mb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-amber-400" />
                <CardTitle className="text-base sm:text-lg">
                  Upload 3 to 7 Reference Selfies
                </CardTitle>
              </div>
              <Badge variant={selfies.length >= 3 ? 'success' : 'warning'}>
                {selfies.length} / 7 uploaded
              </Badge>
            </div>
            <CardDescription>
              Different angles, lighting, and expressions increase matching confidence. Avoid sunglasses and hats.
            </CardDescription>
          </CardHeader>

          {/* Guidelines Box */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-xs text-text-muted">
            <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
              <span className="font-bold text-text-primary block mb-0.5">Good Lighting</span>
              Evenly lit face without strong backlights or deep shadows.
            </div>
            <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
              <span className="font-bold text-text-primary block mb-0.5">Clear Facial View</span>
              No sunglasses, medical masks, or heavy obstruction.
            </div>
            <div className="p-3 rounded-xl bg-surface-2 border border-border/60">
              <span className="font-bold text-text-primary block mb-0.5">Subtle Angles</span>
              Front-facing, slight left tilt, slight right tilt.
            </div>
          </div>

          {/* Previews Grid */}
          {selfies.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-7 gap-3 mb-6">
              {selfies.map((file, idx) => (
                <div
                  key={idx}
                  className="relative aspect-square rounded-xl overflow-hidden border border-border group bg-surface-2"
                >
                  <img
                    src={URL.createObjectURL(file)}
                    alt={`Selfie preview ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeSelfie(idx)}
                    className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-danger transition-colors"
                    aria-label={`Remove selfie ${idx + 1}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 font-mono text-[9px] text-white">
                    #{idx + 1}
                  </span>
                </div>
              ))}
            </div>
          )}

          {/* Add Selfies Button */}
          {selfies.length < 7 && (
            <label className="flex flex-col items-center justify-center p-6 rounded-2xl border-2 border-dashed border-border hover:border-accent/60 bg-surface-2/40 hover:bg-surface-2/70 transition-colors cursor-pointer">
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
              />
              <UploadCloud className="w-6 h-6 text-accent mb-2" />
              <span className="text-xs font-bold text-text-primary">
                Add Selfie Photos
              </span>
              <span className="text-[11px] text-text-muted mt-0.5">
                PNG, JPEG, WebP &bull; Click or tap to browse
              </span>
            </label>
          )}
        </Card>

        {/* Submit Button */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={isSubmitting}
            disabled={!consented || selfies.length < 3}
            className="w-full sm:w-auto font-bold px-8"
          >
            Submit Consent & Enroll
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </form>
    </div>
  )
}
