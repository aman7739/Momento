import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  Sparkles,
  Users,
  Lock,
  ArrowRight,
  Camera,
  CheckCircle2,
  Clock,
  EyeOff,
  Flame,
  FileCheck2,
  Download
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { Badge } from '../components/ui/badge'

export const Landing: React.FC = () => {
  const { user, isPhotographer } = useAuth()
  const [activeTab, setActiveTab] = useState<'guest' | 'photographer'>('guest')

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-bg text-text-primary selection:bg-accent/30">
      {/* Hero Section */}
      <section className="relative px-4 pt-14 pb-20 md:pt-24 md:pb-28 max-w-6xl mx-auto flex flex-col items-center text-center">
        {/* Subtle Lens Focus Ring Accent */}
        <div className="absolute top-12 -z-10 w-96 h-96 rounded-full bg-accent/10 blur-3xl pointer-events-none" />
        <div className="absolute top-36 -z-10 w-80 h-80 rounded-full bg-amber-500/5 blur-3xl pointer-events-none" />

        {/* Eyebrow Pill */}
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface-2 border border-border text-xs text-text-muted mb-8 shadow-sm">
          <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
          <span className="font-semibold text-text-primary">Consent-Based Photo Discovery</span>
          <span className="text-border">|</span>
          <span className="font-mono text-amber-400">Zero Public Links</span>
        </div>

        {/* Main Headline */}
        <h1 className="text-4xl sm:text-5xl md:text-7xl font-extrabold tracking-tight text-text-primary max-w-4xl text-balance leading-[1.08] mb-6">
          Find your moments without exposing everyone else’s.
        </h1>

        <p className="text-base sm:text-lg md:text-xl text-text-muted max-w-2xl mx-auto mb-10 leading-relaxed text-pretty">
          Photographers upload the event collection once. Guests join via secure codes, consent to face matching, and receive only the photos they personally appear in.
        </p>

        {/* Call to Actions */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 w-full max-w-md mb-16">
          {user ? (
            <Button variant="amber" size="lg" className="w-full sm:w-auto text-sm" asChild>
              <Link to={isPhotographer ? '/events' : '/join'}>
                Open {isPhotographer ? 'Photographer Dashboard' : 'Guest Portal'}
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
            </Button>
          ) : (
            <>
              <Button variant="amber" size="lg" className="w-full sm:w-auto text-sm" asChild>
                <Link to="/signup?role=photographer">
                  <Camera className="w-4 h-4 mr-2" />
                  For Photographers
                </Link>
              </Button>
              <Button variant="secondary" size="lg" className="w-full sm:w-auto text-sm" asChild>
                <Link to="/signup?role=guest">
                  <Users className="w-4 h-4 mr-2" />
                  For Event Guests
                </Link>
              </Button>
            </>
          )}
        </div>

        {/* Live Interactive Viewfinder Preview */}
        <div className="w-full max-w-4xl rounded-2xl border border-border bg-surface/80 p-5 md:p-8 backdrop-blur shadow-2xl text-left">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-border/80">
            <div className="flex items-center gap-3">
              <div className="w-3 h-3 rounded-full bg-red-500/80" />
              <div className="w-3 h-3 rounded-full bg-amber-500/80" />
              <div className="w-3 h-3 rounded-full bg-green-500/80" />
              <span className="text-xs font-mono text-text-muted pl-2">
                SESSION #FF-9024 &bull; LENS ACTIVE
              </span>
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="amber" className="text-xs font-mono">
                <Sparkles className="w-3 h-3 mr-1" />
                INSIGHTFACE 512-D
              </Badge>
              <Badge variant="success" className="text-xs font-mono">
                RLS PROTECTED
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            {/* The Old Way vs FaceFind */}
            <div className="p-5 rounded-xl bg-surface-2/60 border border-border flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs text-text-muted mb-3">
                  <span className="font-semibold text-danger">The Traditional Way</span>
                  <span className="font-mono text-[11px]">Uncontrolled Spread</span>
                </div>
                <h4 className="text-sm font-bold text-text-primary mb-2">
                  4,200 photos in a public shared drive
                </h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  Anyone with the link sees every person, every candid, and every family member. Guests scroll for 40 minutes or give up entirely.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-border/60 flex items-center gap-2 text-xs text-danger font-medium">
                <EyeOff className="w-4 h-4 shrink-0" />
                <span>Zero privacy &bull; High friction &bull; Privacy liability</span>
              </div>
            </div>

            <div className="p-5 rounded-xl bg-accent/10 border border-accent/40 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-2 right-2 text-accent/20">
                <Camera className="w-20 h-20 -mr-6 -mt-6" />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-text-muted mb-3">
                  <span className="font-semibold text-accent">The FaceFind Protocol</span>
                  <span className="font-mono text-[11px] text-amber-400">Consent Verified</span>
                </div>
                <h4 className="text-sm font-bold text-text-primary mb-2">
                  Zero-exposure biometric matching
                </h4>
                <p className="text-xs text-text-muted leading-relaxed">
                  PostgreSQL Row-Level Security ensures guests can never query the full event catalog. You see exactly the 18 photos you appear in.
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-accent/20 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-success font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  Matched 18 / 18 photos
                </span>
                <span className="font-mono text-[11px] text-text-muted">
                  90-day auto-expiry
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stepped Process Flow */}
      <section className="px-4 py-20 border-t border-border/80 bg-surface/30">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-16">
            <Badge variant="secondary" className="mb-3">
              THE WORKFLOW
            </Badge>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-text-primary text-pretty mb-3">
              How private discovery works from shoot to gallery
            </h2>
            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              Engineered with privacy-by-design from storage buckets to browser memory.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
            {/* Step 1 */}
            <div className="p-6 rounded-2xl bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-bold text-amber-400 mb-4 block">
                  01
                </span>
                <h3 className="text-sm font-bold text-text-primary mb-2">
                  Create Event & Upload
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Photographers upload the event collection once. Deduplication checks prevent redundant files, and raw images are stored in private S3 buckets.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border/60 text-[11px] font-mono text-text-muted">
                50MB cap &bull; JPEG/PNG/WebP
              </div>
            </div>

            {/* Step 2 */}
            <div className="p-6 rounded-2xl bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-bold text-amber-400 mb-4 block">
                  02
                </span>
                <h3 className="text-sm font-bold text-text-primary mb-2">
                  Unambiguous Join Code
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Hosts share an 8-character code generated without confusing characters (no 0/O, 1/I). Brute-force rate limiting blocks unauthorized lookups.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border/60 text-[11px] font-mono text-text-muted">
                SHA-256 code hash
              </div>
            </div>

            {/* Step 3 */}
            <div className="p-6 rounded-2xl bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-bold text-amber-400 mb-4 block">
                  03
                </span>
                <h3 className="text-sm font-bold text-text-primary mb-2">
                  Consent & 3–7 Selfies
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Explicit DPDP consent is recorded before taking selfies. Once facial vectors are generated, source selfies are purged from storage.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border/60 text-[11px] font-mono text-text-muted">
                Source selfies deleted
              </div>
            </div>

            {/* Step 4 */}
            <div className="p-6 rounded-2xl bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-bold text-amber-400 mb-4 block">
                  04
                </span>
                <h3 className="text-sm font-bold text-text-primary mb-2">
                  Private Personal Stream
                </h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  The guest receives short-lived signed download URLs for only their matched photos. Cross-guest access is physically prohibited by database RLS.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border/60 text-[11px] font-mono text-text-muted">
                Signed URLs expire in 15m
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Audience Portals */}
      <section className="px-4 py-20 max-w-5xl mx-auto">
        <div className="flex justify-center mb-8">
          <div className="inline-flex rounded-xl bg-surface-2 p-1 border border-border">
            <button
              type="button"
              onClick={() => setActiveTab('guest')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'guest'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              For Wedding & Event Guests
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('photographer')}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === 'photographer'
                  ? 'bg-amber-500 text-stone-950 shadow-sm'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              For Professional Photographers
            </button>
          </div>
        </div>

        {activeTab === 'guest' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">No Public Exposure</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Your face never appears in a searchable public gallery. You only see yourself and your approved memories.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
                  <Clock className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">Instant Delivery</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  No waiting weeks for photographers to categorize folders. Matches appear directly in your private feed.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4">
                  <Download className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">Full Resolution Downloads</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Direct high-res originals without the brutal compression of social media or messaging apps.
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent mb-4">
                  <Flame className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">Upload Once, Done</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Drag and drop 2,000+ photos. The system handles browser SHA-256 deduplication and concurrent background indexing.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent mb-4">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">Zero Guest Inquiries</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Eliminate 50+ WhatsApp messages asking "did you take any photos of me at the reception?". Guests self-serve.
                </p>
              </CardContent>
            </Card>

            <Card className="bg-surface/80 border-border">
              <CardContent className="p-6">
                <div className="w-10 h-10 rounded-xl bg-accent/10 border border-accent/30 flex items-center justify-center text-accent mb-4">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-text-primary text-base mb-2">Client Trust & Compliance</h3>
                <p className="text-xs text-text-muted leading-relaxed">
                  Provide clients with enterprise-grade privacy compliance and audit logs for every decision and match.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-border/80 py-8 text-center text-xs text-text-muted font-mono bg-surface/20">
        <div className="max-w-6xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-text-primary font-bold">
            <Camera className="w-4 h-4 text-amber-400" />
            <span>FaceFind</span>
            <span className="text-text-muted font-normal font-sans text-xs">
              &bull; Private consent-based photo discovery
            </span>
          </div>
          <div className="text-[11px] text-text-muted">
            Strict DPDP Compliance &bull; PostgreSQL RLS &bull; Built 2026
          </div>
        </div>
      </footer>
    </div>
  )
}
