import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { Lock, AlertCircle, CheckCircle2, ArrowRight, ArrowLeft } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { BrandMark } from '../components/ViewfinderMark'

export const ResetPassword: React.FC = () => {
  const { user, loading: authLoading, isPhotographer, updatePassword, error, clearError } = useAuth()
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [updated, setUpdated] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    clearError()
    setValidationError(null)

    if (newPassword.length < 6) {
      setValidationError('Password must be at least 6 characters long.')
      return
    }
    if (newPassword !== confirmPassword) {
      setValidationError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    const { error: updateErr } = await updatePassword(newPassword)
    setSubmitting(false)

    if (!updateErr) {
      setUpdated(true)
    }
  }

  const displayError = validationError || error

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 py-12">
      <Card className="w-full max-w-md bg-surface border-border p-6 sm:p-8 reveal-up">
        <div className="text-center mb-8">
          <BrandMark className="w-10 h-10 mx-auto mb-4" />
          <h1 className="text-2xl font-medium tracking-tight text-text-primary">
            Set a new password
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Choose a strong password for your Momento account
          </p>
        </div>

        {updated ? (
          <div className="space-y-5 text-center">
            <Alert variant="success" className="text-left">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
              <AlertTitle>Password Updated</AlertTitle>
              <AlertDescription>
                Your password has been updated. You can continue straight into your workspace.
              </AlertDescription>
            </Alert>
            <Button variant="amber" size="lg" className="w-full" asChild>
              <Link to={isPhotographer ? '/events' : '/join'}>
                Continue to Workspace
                <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
              </Link>
            </Button>
          </div>
        ) : !authLoading && !user ? (
          <div className="space-y-5 text-center">
            <Alert variant="destructive" className="text-left">
              <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
              <AlertTitle>Reset Link Expired or Missing</AlertTitle>
              <AlertDescription>
                Open the password reset link directly from your email, or request a new reset link on the sign-in page.
              </AlertDescription>
            </Alert>
            <Button variant="outline" size="lg" className="w-full" asChild>
              <Link to="/login">
                <ArrowLeft className="w-4 h-4 mr-2" strokeWidth={1.5} />
                Back to Sign In
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {displayError && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
                <AlertTitle>Unable to Update Password</AlertTitle>
                <AlertDescription>{displayError}</AlertDescription>
              </Alert>
            )}

            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-medium text-text-secondary mb-2"
              >
                New password
              </label>
              <div className="relative">
                <Input
                  id="new-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="pl-10"
                />
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
              </div>
            </div>

            <div>
              <label
                htmlFor="confirm-new-password"
                className="block text-xs font-medium text-text-secondary mb-2"
              >
                Confirm new password
              </label>
              <div className="relative">
                <Input
                  id="confirm-new-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  className="pl-10"
                />
                <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
              </div>
            </div>

            <Button
              type="submit"
              variant="amber"
              size="lg"
              loading={submitting || authLoading}
              className="w-full mt-2"
            >
              Update Password
              <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
            </Button>
          </form>
        )}
      </Card>
    </div>
  )
}
