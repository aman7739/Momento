import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/database'
import { Camera, Lock, Mail, User, Phone, ChevronDown, AlertCircle, ArrowRight, ShieldCheck, Users, CheckCircle2 } from 'lucide-react'
import { LEAD_COUNTRY_CODES, validatePhoneDigits } from '../lib/leads'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { BrandMark } from '../components/ViewfinderMark'

export const Signup: React.FC = () => {
  const [searchParams] = useSearchParams()
  const initialRole = (searchParams.get('role') as UserRole) || 'guest'

  const [role, setRole] = useState<UserRole>(initialRole)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [phoneCountryCode, setPhoneCountryCode] = useState('+91')
  const [phoneNumber, setPhoneNumber] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const { signUp, error, clearError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const fromLocation = (location.state as any)?.from
  const redirectTarget = fromLocation
    ? `${fromLocation.pathname || ''}${fromLocation.search || ''}`
    : null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    clearError()
    setLocalError(null)
    setSuccessMsg(null)

    let phonePayload: { countryCode: string; number: string } | undefined
    if (role === 'photographer') {
      const checked = validatePhoneDigits(phoneNumber, 'mobile number')
      if (!checked.valid) {
        setLocalError(checked.error || 'Please enter a valid mobile number (7 to 15 digits).')
        return
      }
      phonePayload = {
        countryCode: phoneCountryCode,
        number: checked.digits
      }
    }

    setLoading(true)
    const { error: signUpError, needsEmailConfirmation } = await signUp(
      email,
      password,
      displayName,
      role,
      phonePayload
    )
    setLoading(false)

    if (!signUpError) {
      if (needsEmailConfirmation) {
        setSuccessMsg(
          'Account created. Please check your email and click the confirmation link, then sign in.'
        )
        return
      }
      setSuccessMsg('Account created. Redirecting to your workspace...')
      setTimeout(() => {
        const destination =
          role === 'photographer' ? '/events' : redirectTarget || '/join'
        navigate(destination, { replace: true })
      }, 1000)
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 py-12">
      <Card className="w-full max-w-md bg-surface border-border p-6 sm:p-8 reveal-up">
        <div className="text-center mb-8">
          <BrandMark className="w-10 h-10 mx-auto mb-4" />
          <h1 className="text-2xl font-medium tracking-tight text-text-primary">
            Create your account
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Join Momento for private, consent-driven photo discovery
          </p>
        </div>

        {(localError || error) && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Registration Failed</AlertTitle>
            <AlertDescription>{localError || error}</AlertDescription>
          </Alert>
        )}

        {successMsg && (
          <Alert variant="success" className="mb-6">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Account Created</AlertTitle>
            <AlertDescription>{successMsg}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset>
            <legend className="block text-xs font-medium text-text-secondary mb-2">
              Select your role
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Account Role">
              <button
                type="button"
                role="radio"
                aria-checked={role === 'guest'}
                onClick={() => {
                  setRole('guest')
                  setLocalError(null)
                }}
                className={`p-3.5 rounded-xl border text-left flex flex-col gap-1.5 transition-[background-color,border-color] duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px] cursor-pointer min-w-0 ${
                  role === 'guest'
                    ? 'bg-accent/10 border-accent/60 text-text-primary'
                    : 'bg-surface-2 border-border text-text-muted hover:border-text-muted/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-xs text-text-primary">
                    <Users className="w-4 h-4 text-text-secondary shrink-0" strokeWidth={1.5} />
                    Guest
                  </span>
                  {role === 'guest' && (
                    <CheckCircle2 className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </div>
                <span className="text-xs leading-snug text-text-secondary">
                  Find my photos from events
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={role === 'photographer'}
                onClick={() => {
                  setRole('photographer')
                  setLocalError(null)
                }}
                className={`p-3.5 rounded-xl border text-left flex flex-col gap-1.5 transition-[background-color,border-color] duration-150 ease-out focus:outline-none focus-visible:ring-2 focus-visible:ring-accent min-h-[44px] cursor-pointer min-w-0 ${
                  role === 'photographer'
                    ? 'bg-accent/10 border-accent/60 text-text-primary'
                    : 'bg-surface-2 border-border text-text-muted hover:border-text-muted/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-medium text-xs text-text-primary">
                    <Camera className="w-4 h-4 text-text-secondary shrink-0" strokeWidth={1.5} />
                    Photographer
                  </span>
                  {role === 'photographer' && (
                    <CheckCircle2 className="w-4 h-4 text-accent shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                </div>
                <span className="text-xs leading-snug text-text-secondary">
                  Host events and upload shoots
                </span>
              </button>
            </div>
          </fieldset>

          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Full name
            </label>
            <div className="relative">
              <Input
                id="signup-name"
                type="text"
                required
                autoComplete="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Aman Kumar"
                className="pl-10"
              />
              <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </div>
          </div>

          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Email address
            </label>
            <div className="relative">
              <Input
                id="signup-email"
                type="email"
                required
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-10"
              />
              <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </div>
          </div>

          {role === 'photographer' && (
            <div>
              <label
                htmlFor="signup-phone"
                className="block text-xs font-medium text-text-secondary mb-2"
              >
                Mobile number <span className="text-danger">*</span>
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex items-center shrink-0">
                  <select
                    aria-label="Mobile country code"
                    value={phoneCountryCode}
                    onChange={(e) => setPhoneCountryCode(e.target.value)}
                    className="h-10 appearance-none bg-surface-2 border border-border rounded-[10px] pl-3 pr-7 text-xs font-mono text-text-primary focus:outline-none focus:border-accent cursor-pointer tabular-figures"
                  >
                    {LEAD_COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.dial}>
                        {c.code} {c.dial}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-2"
                    strokeWidth={1.5}
                  />
                </div>
                <div className="relative flex-1">
                  <Input
                    id="signup-phone"
                    type="tel"
                    required
                    autoComplete="tel-national"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="pl-10 tabular-figures"
                  />
                  <Phone className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
                </div>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="signup-password"
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="pl-10"
              />
              <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </div>
          </div>

          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={loading}
            className="w-full mt-2"
          >
            Create Account
            <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
          </Button>
        </form>

        <p className="text-center text-xs text-text-secondary mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-accent font-medium hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
