import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { Camera, LogOut, User as UserIcon } from 'lucide-react'

export function Navbar() {
  const { user, profile, isPhotographer, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <header className="border-b border-border bg-surface/80 backdrop-blur sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2.5 font-bold tracking-tight text-text-primary hover:opacity-90">
            <div className="w-8 h-8 rounded-lg bg-accent/20 border border-accent/30 flex items-center justify-center text-accent">
              <Camera className="w-4 h-4" />
            </div>
            <span>FaceFind</span>
          </Link>

          {user && (
            <nav className="hidden md:flex items-center gap-4 text-sm font-medium">
              {isPhotographer ? (
                <>
                  <Link to="/events" className="text-text-muted hover:text-text-primary transition-colors">
                    My Events
                  </Link>
                  <Link to="/events/create" className="text-text-muted hover:text-text-primary transition-colors">
                    Create Event
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/join" className="text-text-muted hover:text-text-primary transition-colors">
                    Join Event
                  </Link>
                  <Link to="/my-photos" className="text-text-muted hover:text-text-primary transition-colors">
                    My Photos
                  </Link>
                </>
              )}
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface-2 border border-border text-xs">
                <UserIcon className="w-3.5 h-3.5 text-accent" />
                <span className="font-medium text-text-primary max-w-[120px] truncate">
                  {profile?.display_name || user.email?.split('@')[0]}
                </span>
                <span className="px-1.5 py-0.5 rounded text-[10px] uppercase font-mono font-semibold bg-accent/20 text-accent">
                  {profile?.role || 'user'}
                </span>
              </div>

              <button
                onClick={handleSignOut}
                className="p-2 rounded-lg text-text-muted hover:text-danger hover:bg-surface-2 transition-colors"
                title="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-sm">
              <Link
                to="/login"
                className="text-text-muted hover:text-text-primary transition-colors font-medium px-3 py-1.5"
              >
                Sign In
              </Link>
              <Link
                to="/signup"
                className="px-3.5 py-1.5 rounded-lg bg-accent text-white font-medium hover:bg-accent-hover transition-colors shadow-sm"
              >
                Get Started
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
