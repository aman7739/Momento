import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Camera, Lock, Mail, AlertCircle, ArrowRight } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'

export const Login: React.FC = () => {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const { signIn, error, clearError } = useAuth()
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

  // Quick testing seed fill helper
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
      <Card className="w-full max-w-md bg-surface border-border p-6 sm:p-8 shadow-2xl">
        <div className="text-center mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-surface-2 to-surface border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto mb-4 font-bold shadow-inner">
            <Camera className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-text-primary">
            Sign in to Momento
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Access your private event photo dashboard
          </p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" />
            <AlertTitle>Authentication Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-email"
              className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2"
            >
              Email Address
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
              <Mail className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block text-xs font-mono font-bold text-text-muted uppercase tracking-wider mb-2"
            >
              Password
            </label>
            <div className="relative">
              <Input
                id="login-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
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
            Sign In to Momento
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>
        </form>

        {/* Quick Dev Seed Credentials */}
        <div className="mt-8 pt-6 border-t border-border/80">
          <p className="text-[11px] font-mono text-text-muted text-center mb-3">
            DEV QUICK-FILL TEST ACCOUNTS
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillSeedUser('photographer')}
              className="text-xs"
            >
              Photographer Seed
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => fillSeedUser('guest')}
              className="text-xs"
            >
              Guest Seed
            </Button>
          </div>
        </div>

        <div className="mt-6 text-center text-xs text-text-muted">
          Don&rsquo;t have an account yet?{' '}
          <Link to="/signup" state={location.state} className="text-amber-400 font-bold hover:underline">
            Create an account
          </Link>
        </div>
      </Card>
    </div>
  )
}
