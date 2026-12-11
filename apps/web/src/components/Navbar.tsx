import React, { useState } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { LogOut, User as UserIcon, Menu, X, PlusCircle, Images } from 'lucide-react'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { BrandMark } from './ViewfinderMark'
import { ThemeToggle } from './ThemeToggle'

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

  const navLinkClass = (active: boolean) =>
    `inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-[13px] font-medium whitespace-nowrap transition-[background-color,color] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
      active
        ? 'bg-surface-2 text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
        : 'text-text-secondary hover:text-text-primary hover:bg-surface'
    }`

  return (
    <header className="border-b border-border bg-bg sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand + Navigation */}
        <div className="flex items-center gap-6 sm:gap-8 min-w-0">
          <Link
            to="/"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 text-text-primary hover:opacity-90 transition-opacity duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-lg"
          >
            <BrandMark />
            <span className="text-[15px] sm:text-[17px] font-medium tracking-[-0.02em] text-text-primary">
              Momento
            </span>
          </Link>

          {user && (
            <nav className="hidden lg:flex items-center gap-1" aria-label="Primary">
              {isPhotographer ? (
                <>
                  <Link to="/events" className={navLinkClass(isActive('/events'))}>
                    My Events
                  </Link>
                  <Link
                    to="/events/create"
                    className={navLinkClass(isActive('/events/create'))}
                  >
                    <PlusCircle className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
                    Create Event
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/join" className={navLinkClass(isActive('/join'))}>
                    Join Event
                  </Link>
                  <Link to="/enroll" className={navLinkClass(isActive('/enroll'))}>
                    Selfie Enrollment
                  </Link>
                  <Link to="/my-photos" className={navLinkClass(isActive('/my-photos'))}>
                    <Images className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
                    My Photos
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <ThemeToggle />

          {user ? (
            <div className="flex items-center gap-2.5">
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-border text-xs">
                <UserIcon className="w-3.5 h-3.5 text-text-muted" strokeWidth={1.5} />
                <span className="font-medium text-text-primary max-w-[130px] truncate">
                  {profile?.display_name || user.email?.split('@')[0]}
                </span>
                <span className="text-border">|</span>
                <span className="font-mono text-[11px] text-text-muted">
                  {profile?.role || 'guest'}
                </span>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSignOut}
                title="Sign out of account"
                aria-label="Sign out"
                className="gap-1.5 text-text-secondary hover:text-danger hover:border-danger/40"
              >
                <LogOut className="w-4 h-4" strokeWidth={1.5} />
                <span className="hidden sm:inline">Sign Out</span>
              </Button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="lg:hidden p-2 rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={mobileMenuOpen ? 'Close mobile menu' : 'Open mobile menu'}
                aria-expanded={mobileMenuOpen}
              >
                {mobileMenuOpen ? (
                  <X className="w-5 h-5" strokeWidth={1.5} />
                ) : (
                  <Menu className="w-5 h-5" strokeWidth={1.5} />
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
              <Link
                to="/login"
                className="whitespace-nowrap text-xs sm:text-sm font-medium text-text-secondary hover:text-text-primary transition-colors duration-150 px-1.5 py-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Sign In
              </Link>
              <Button variant="amber" size="sm" className="h-8 sm:h-9 px-2.5 sm:px-3.5 text-xs whitespace-nowrap" asChild>
                <Link to="/signup">Get Started</Link>
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && user && (
        <div className="lg:hidden border-t border-border bg-surface p-4 space-y-2 fade-enter">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-border">
            <div className="flex items-center gap-2 text-xs">
              <UserIcon className="w-4 h-4 text-text-muted" strokeWidth={1.5} />
              <span className="font-medium text-text-primary">
                {profile?.display_name || user.email?.split('@')[0]}
              </span>
            </div>
            <Badge variant={isPhotographer ? 'amber' : 'secondary'}>
              {profile?.role || 'guest'}
            </Badge>
          </div>

          {isPhotographer ? (
            <>
              <Link
                to="/events"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-primary hover:bg-surface-2 transition-colors"
              >
                My Events
              </Link>
              <Link
                to="/events/create"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-primary hover:bg-surface-2 transition-colors"
              >
                Create Event
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/join"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-primary hover:bg-surface-2 transition-colors"
              >
                Join Event
              </Link>
              <Link
                to="/enroll"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-primary hover:bg-surface-2 transition-colors"
              >
                Selfie Enrollment
              </Link>
              <Link
                to="/my-photos"
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-text-primary hover:bg-surface-2 transition-colors"
              >
                My Photos
              </Link>
            </>
          )}

          <div className="pt-2 border-t border-border">
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-medium text-danger hover:bg-danger/10 transition-colors"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.5} />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  )
}
