import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Camera, LogOut, User as UserIcon, Menu, X, PlusCircle, Sparkles } from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'

export const Navbar: React.FC = () => {
  const { user, profile, isPhotographer, signOut } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const handleSignOut = async () => {
    try {
      await signOut()
    } finally {
      setMobileMenuOpen(false)
      navigate('/login', { replace: true })
    }
  }

  const isActive = (path: string) => location.pathname === path

  return (
    <header className="border-b border-border bg-surface/90 backdrop-blur-md sticky top-0 z-40 transition-colors">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        {/* Brand */}
        <div className="flex items-center gap-8">
          <Link
            to="/"
            className="flex items-center gap-2.5 font-bold tracking-tight text-text-primary hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
          >
            <div className="relative w-9 h-9 rounded-xl bg-gradient-to-br from-surface-2 to-surface border border-border/80 flex items-center justify-center text-amber-400 shadow-inner">
              <Camera className="w-4 h-4" />
              <div className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-accent" />
            </div>
            <div className="flex flex-col">
              <span className="text-base font-extrabold tracking-tight text-text-primary leading-tight">
                Momento
              </span>
              <span className="text-[10px] font-mono text-text-muted leading-none">
                Your Moments &bull; Your Memories
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          {user && (
            <nav className="hidden md:flex items-center gap-1.5 text-xs font-semibold">
              {isPhotographer ? (
                <>
                  <Link
                    to="/events"
                    className={`px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive('/events')
                        ? 'bg-surface-2 text-text-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface/60'
                    }`}
                  >
                    My Events
                  </Link>
                  <Link
                    to="/events/create"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive('/events/create')
                        ? 'bg-surface-2 text-text-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface/60'
                    }`}
                  >
                    <PlusCircle className="w-3.5 h-3.5 text-accent" />
                    Create Event
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/join"
                    className={`px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive('/join')
                        ? 'bg-surface-2 text-text-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface/60'
                    }`}
                  >
                    Join Event
                  </Link>
                  <Link
                    to="/enroll"
                    className={`px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive('/enroll')
                        ? 'bg-surface-2 text-text-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface/60'
                    }`}
                  >
                    Selfie Enrollment
                  </Link>
                  <Link
                    to="/my-photos"
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      isActive('/my-photos')
                        ? 'bg-surface-2 text-text-primary'
                        : 'text-text-muted hover:text-text-primary hover:bg-surface/60'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    My Photos
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-2/80 border border-border text-xs">
                <UserIcon className="w-3.5 h-3.5 text-accent" />
                <span className="font-medium text-text-primary max-w-[130px] truncate">
                  {profile?.display_name || user.email?.split('@')[0]}
                </span>
                <Badge variant={isPhotographer ? 'amber' : 'default'} className="text-[10px]">
                  {profile?.role || 'guest'}
                </Badge>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                title="Sign out of account"
                aria-label="Sign out"
                className="gap-1.5 text-xs text-text-muted hover:text-danger hover:border-danger/40"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="md:hidden p-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={mobileMenuOpen ? 'Close mobile menu' : 'Open mobile menu'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" asChild>
                <Link to="/login">Sign In</Link>
              </Button>
              <Button variant="amber" size="sm" asChild>
                <Link to="/signup">Get Started</Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && user && (
        <div className="md:hidden border-t border-border bg-surface p-4 space-y-2 animate-in slide-in-from-top-2 duration-150">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-border/60">
            <div className="flex items-center gap-2 text-xs">
              <UserIcon className="w-3.5 h-3.5 text-accent" />
              <span className="font-semibold text-text-primary">
                {profile?.display_name || user.email?.split('@')[0]}
              </span>
            </div>
            <Badge variant={isPhotographer ? 'amber' : 'default'}>
              {profile?.role || 'guest'}
            </Badge>
          </div>

          {isPhotographer ? (
            <>
              <Link
                to="/events"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-2 transition-colors"
              >
                My Events
              </Link>
              <Link
                to="/events/create"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-2 transition-colors"
              >
                Create Event
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-2 transition-colors"
              >
                Join Event
              </Link>
              <Link
                to="/enroll"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-2 transition-colors"
              >
                Selfie Enrollment
              </Link>
              <Link
                to="/my-photos"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-xl text-sm font-semibold text-text-primary hover:bg-surface-2 transition-colors"
              >
                My Photos
              </Link>
            </>
          )}

          <div className="pt-2 border-t border-border/60">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold text-danger hover:bg-danger/10 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
