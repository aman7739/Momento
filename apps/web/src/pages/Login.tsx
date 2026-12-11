import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Lock, Mail, AlertCircle, ArrowRight, CheckCircle2, ArrowLeft } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { BrandMark } from '../components/ViewfinderMark'

export const Login: React.FC = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [resetSent, setResetSent] = useState(false)
  const { signIn, requestPasswordReset, error, clearError } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const fromLocation = (location.state as any)?.from
  const rawFrom = fromLocation
    ? `${fromLocation.pathname || '/'}${fromLocation.search || ''}`
    : '/'
  const from = rawFrom.startsWith('/') && !rawFrom.startsWith('//') ? rawFrom : '/'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    clearError()

    const { error: signInError } = await signIn(email, password)
    setLoading(false)

    if (!signInError) {
      navigate(from, { replace: true })
    }
  }

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    clearError()
    setResetSent(false)

    const { error: resetError } = await requestPasswordReset(email)
    setLoading(false)

    if (!resetError) {
      setResetSent(true)
    }
  }

  const fillSeedUser = (role: 'photographer' | 'guest') => {
    if (role === 'photographer') {
      setEmail('photographer@facefind.test')
      setPassword('password123')
    } else {
      setEmail('guest@facefind.test')
      setPassword('password123')
    }
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-4 py-12">
      <Card className="w-full max-w-md bg-surface border-border p-6 sm:p-8 reveal-up">
        <div className="text-center mb-8">
          <BrandMark className="w-10 h-10 mx-auto mb-4" />
          <h1 className="text-2xl font-medium tracking-tight text-text-primary">
            {resetMode ? 'Reset your password' : 'Sign in to Momento'}
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            {resetMode
              ? 'We will email you a secure link to choose a new password'
              : 'Access your private event photo workspace'}
          </p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>{resetMode ? 'Reset Failed' : 'Authentication Failed'}</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {resetMode ? (
          resetSent ? (
            <div className="space-y-4">
              <Alert variant="success">
                <CheckCircle2 className="w-4 h-4" strokeWidth={1.5} />
                <AlertTitle>Reset Email Sent</AlertTitle>
                <AlertDescription>
                  If an account exists for <span className="font-medium">{email}</span>, check your inbox for a password reset link.
                </AlertDescription>
              </Alert>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="w-full"
                onClick={() => {
                  clearError()
                  setResetSent(false)
                  setResetMode(false)
                }}
              >
                <ArrowLeft className="w-4 h-4 mr-2" strokeWidth={1.5} />
                Back to Sign In
              </Button>
            </div>
          ) : (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="reset-email"
                  className="block text-xs font-medium text-text-secondary mb-2"
                >
                  Email address
                </label>
                <div className="relative">
                  <Input
                    id="reset-email"
                    type="email"
                    required
                    autoComplete="email"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="pl-10"
                  />
                  <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
                </div>
              </div>

              <Button
                type="submit"
                variant="amber"
                size="lg"
                loading={loading}
                className="w-full mt-2"
              >
                Send Reset Link
                <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
              </Button>

              <button
                type="button"
                onClick={() => {
                  clearError()
                  setResetMode(false)
                }}
                className="w-full py-2 text-xs text-text-secondary hover:text-text-primary transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Back to Sign In
              </button>
            </form>
          )
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-medium text-text-secondary mb-2"
            >
              Email address
            </label>
            <div className="relative">
              <Input
                id="login-email"
                type="email"
                required
                autoComplete="email"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="pl-10"
              />
              <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.5} />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-text-secondary"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  clearError()
                  setResetSent(false)
                  setResetMode(true)
                }}
                className="text-xs font-medium text-accent hover:underline cursor-pointer rounded px-1 py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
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
            Sign In to Momento
            <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
          </Button>
        </form>
        )}

        <div className="mt-8 pt-6 border-t border-border">
          <p className="text-xs text-text-muted text-center mb-3">
            Quick-fill test accounts
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillSeedUser('photographer')}
            >
              Photographer Seed
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillSeedUser('guest')}
            >
              Guest Seed
            </Button>
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-text-secondary">
          Don&rsquo;t have an account yet?{' '}
          <Link to="/signup" state={location.state} className="text-accent font-medium hover:underline">
            Create an account
          </Link>
        </div>
      </Card>
    </div>
  )
}
