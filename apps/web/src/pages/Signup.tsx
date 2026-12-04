import React, { useState } from 'react'
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import type { UserRole } from '../types/database'
import { Camera, Lock, Mail, User, AlertCircle, ArrowRight, ShieldCheck, Users } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { Badge } from '../components/ui/badge'

export const Signup: React.FC = () => {
  const [searchParams] = useSearchParams()
  const initialRole = (searchParams.get('role') as UserRole) || 'guest'

  const [role, setRole] = useState<UserRole>(initialRole)
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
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
    setLoading(true)
    clearError()
    setSuccessMsg(null)

    const { error: signUpError, needsEmailConfirmation } = await signUp(
      email,
      password,
      displayName,
      role
    )
    setLoading(false)

    if (!signUpError) {
      if (needsEmailConfirmation) {
        setSuccessMsg(
          'Account created! Please check your email and click the confirmation link, then sign in.'
        )
        return
      }
      setSuccessMsg('Account created successfully. Redirecting to your workspace...')
      setTimeout(() => {
        const destination =
          role === 'photographer' ? '/events' : redirectTarget || '/join'
        navigate(destination, { replace: true })
      }, 1000)
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 py-12">
      <Card className="w-full max-w-md bg-surface border-border p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-surface-2 to-surface border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4 font-bold shadow-inner">
            <Camera className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Create your account
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Join Momento for private, consent-driven photo discovery
          </p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" />
            <AlertTitle>Registration Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {successMsg && (
          <Alert variant="success" className="mb-6">
            <ShieldCheck className="w-4 h-4" />
            <AlertTitle>Account Created</AlertTitle>
            <AlertDescription>{successMsg}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Role Selection */}
          <fieldset>
            <legend className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2">
              Select Your Role
            </legend>
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account Role">
              <button
                type="button"
                role="radio"
                aria-checked={role === 'guest'}
                onClick={() => setRole('guest')}
                className={`p-3.5 rounded-xl border text-left flex flex-col gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 min-h-[44px] ${
                  role === 'guest'
                    ? 'bg-amber-400/10 border-amber-500/60 text-text-primary shadow-sm'
                    : 'bg-surface-2/60 border-border text-text-muted hover:border-text-muted/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-xs text-text-primary">
                    <Users className="w-4 h-4 text-amber-400" />
                    Guest
                  </span>
                  {role === 'guest' && <Badge variant="amber" className="text-[10px] py-0 px-1.5">Active</Badge>}
                </div>
                <span className="text-[11px] leading-snug text-text-muted">
                  Find my private photos from events
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={role === 'photographer'}
                onClick={() => setRole('photographer')}
                className={`p-3.5 rounded-xl border text-left flex flex-col gap-1.5 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 min-h-[44px] ${
                  role === 'photographer'
                    ? 'bg-amber-400/10 border-amber-500/60 text-text-primary shadow-sm'
                    : 'bg-surface-2/60 border-border text-text-muted hover:border-text-muted/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-xs text-text-primary">
                    <Camera className="w-4 h-4 text-amber-400" />
                    Photographer
                  </span>
                  {role === 'photographer' && <Badge variant="amber" className="text-[10px] py-0 px-1.5">Active</Badge>}
                </div>
                <span className="text-[11px] leading-snug text-text-muted">
                  Host events & upload photo batches
                </span>
              </button>
            </div>
          </fieldset>

          {/* Full Name */}
          <div>
            <label
              htmlFor="signup-name"
              className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2"
            >
              Full Name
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
              <User className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Email Address */}
          <div>
            <label
              htmlFor="signup-email"
              className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2"
            >
              Email Address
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
              <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Password */}
          <div>
            <label
              htmlFor="signup-password"
              className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2"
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
              <Lock className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <Button
            type="submit"
            variant="amber"
            size="lg"
            loading={loading}
            className="w-full font-bold mt-2 text-sm"
          >
            Create Account
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </form>

        <p className="text-center text-xs text-text-muted mt-6">
          Already have an account?{' '}
          <Link to="/login" className="text-amber-400 font-bold hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
