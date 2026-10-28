import { Link } from 'react-router-dom'
import { ShieldCheck, Sparkles, Users, Lock, ArrowRight, Camera } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

export function Landing() {
  const { user, isPhotographer } = useAuth()

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)]">
      {/* Hero Section */}
      <section className="relative px-4 pt-16 pb-20 md:pt-24 md:pb-32 max-w-5xl mx-auto text-center flex-1 flex flex-col justify-center items-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-border text-xs font-mono text-accent mb-6">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Zero-Knowledge Event Photo Discovery</span>
        </div>

        <h1 className="text-4xl md:text-6xl font-extrabold tracking-tight text-text-primary max-w-3xl leading-tight md:leading-tight mb-6">
          Find your photos. <br />
          <span className="text-accent">Keep everyone else’s private.</span>
        </h1>

        <p className="text-base md:text-lg text-text-muted max-w-2xl mx-auto mb-10 leading-relaxed">
          No public galleries. No endless scrolling through strangers. Photographers upload the event once, 
          guests consent and upload selfies, and receive only the photos they appear in.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-md">
          {user ? (
            <Link
              to={isPhotographer ? '/events' : '/join'}
              className="w-full sm:w-auto px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white font-semibold transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/20"
            >
              Go to Dashboard
              <ArrowRight className="w-4 h-4" />
            </Link>
          ) : (
            <>
              <Link
                to="/signup?role=photographer"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-accent hover:bg-accent-hover text-white font-semibold transition-all flex items-center justify-center gap-2 shadow-lg shadow-accent/20"
              >
                <Camera className="w-4 h-4" />
                I'm a Photographer
              </Link>
              <Link
                to="/signup?role=guest"
                className="w-full sm:w-auto px-6 py-3 rounded-xl bg-surface hover:bg-surface-2 border border-border text-text-primary font-semibold transition-all flex items-center justify-center gap-2"
              >
                <Users className="w-4 h-4" />
                I'm a Guest
              </Link>
            </>
          )}
        </div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-20 text-left w-full">
          <div className="p-6 rounded-2xl bg-surface border border-border">
            <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-4">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-text-primary text-base mb-2">Structural Privacy</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              Guests cannot browse the event collection. PostgreSQL Row Level Security enforces that you only see your authenticated matches.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-surface border border-border">
            <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-4">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-text-primary text-base mb-2">DPDP Compliant Consent</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              Explicit biometric consent required before any selfie upload. Guests can withdraw consent and delete their embeddings anytime.
            </p>
          </div>

          <div className="p-6 rounded-2xl bg-surface border border-border">
            <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent mb-4">
              <Sparkles className="w-5 h-5" />
            </div>
            <h3 className="font-semibold text-text-primary text-base mb-2">AI Face Matching</h3>
            <p className="text-sm text-text-muted leading-relaxed">
              InsightFace 512-dimensional vector pipeline with dual thresholds: auto-approval for high confidence, and review queues for edge cases.
            </p>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-border py-6 text-center text-xs text-text-muted font-mono">
        FaceFind &copy; 2026 &bull; Private Event Photo Discovery
      </footer>
    </div>
  )
}
