import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Lock, Mail, AlertCircle, ArrowRight } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input } from '../components/ui/input'
import { Alert, AlertTitle, AlertDescription } from '../components/ui/alert'
import { BrandMark } from '../components/ViewfinderMark'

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
            Sign in to Momento
          </h1>
          <p className="text-sm text-text-secondary mt-1.5">
            Access your private event photo workspace
          </p>
        </div>

        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertCircle className="w-4 h-4" strokeWidth={1.5} />
            <AlertTitle>Authentication Failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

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
            <label
              htmlFor="login-password"
              className="block text-xs font-medium text-text-secondary mb-2"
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
