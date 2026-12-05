import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  Users,
  Lock,
  ArrowRight,
  Camera,
  Clock,
  EyeOff,
  FileCheck2,
  Download,
  Aperture,
  QrCode
} from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useThemeStore } from '../store/themeStore'
import { Button } from '../components/ui/button'
import { Card, CardContent } from '../components/ui/card'
import { BrandMark, ViewfinderCorners } from '../components/ViewfinderMark'

interface SampleFrame {
  id: string
  frame: string
  moment: string
  time: string
  matchesAnanya: boolean
}

const CONTACT_FRAMES: SampleFrame[] = [
  { id: 'f1', frame: '004', moment: 'Bridal entrance, south aisle', time: '18:12', matchesAnanya: true },
  { id: 'f2', frame: '007', moment: 'Stage wide, string quartet', time: '18:29', matchesAnanya: false },
  { id: 'f3', frame: '011', moment: 'Toast at table four', time: '19:04', matchesAnanya: true },
  { id: 'f4', frame: '014', moment: 'Courtyard lantern lighting', time: '19:22', matchesAnanya: false },
  { id: 'f5', frame: '018', moment: 'Portrait by east steps', time: '19:48', matchesAnanya: true },
  { id: 'f6', frame: '023', moment: 'Reception dance floor wide', time: '20:35', matchesAnanya: false }
]

export const Landing: React.FC = () => {
  const { user, isPhotographer } = useAuth()
  const theme = useThemeStore((s) => s.theme)
  const isDark = theme === 'dark'
  const [activeTab, setActiveTab] = useState<'guest' | 'photographer'>('guest')
  const [rollMode, setRollMode] = useState<'guest' | 'full'>('guest')

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-bg text-text-primary selection:bg-accent/25">
      {/* Hero with Darkroom Lens Scene */}
      <section className="relative overflow-hidden border-b border-border">
        {/* Night mode: Edge-to-edge blended darkroom backdrop */}
        {isDark && (
          <div className="absolute inset-0 pointer-events-none select-none" aria-hidden="true">
            <img
              src="/hero-darkroom.jpg"
              alt=""
              className="w-full h-full object-cover object-right opacity-80"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, #161513 0%, rgba(22,21,19,0.92) 42%, rgba(22,21,19,0.45) 75%, rgba(22,21,19,0.72) 100%), linear-gradient(180deg, rgba(22,21,19,0.4) 0%, rgba(22,21,19,0) 35%, #161513 100%)'
              }}
            />
          </div>
        )}

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-14 pb-16 md:pt-20 md:pb-20">
          <div className={isDark ? 'max-w-2xl' : 'grid grid-cols-1 lg:grid-cols-12 gap-10 items-center'}>
            <div className={isDark ? '' : 'lg:col-span-7'}>
              <p className="text-xs font-mono text-text-secondary mb-5 reveal-up">
                Consent-based event photo delivery &middot; Zero public links
              </p>

              <h1 className="font-serif font-normal text-4xl sm:text-5xl md:text-[62px] tracking-[-0.025em] text-text-primary leading-[1.04] mb-6 reveal-up stagger-1 text-balance">
                Find your moments without exposing everyone else’s.
              </h1>

              <p className="text-base sm:text-lg text-text-secondary max-w-[34rem] mb-8 leading-relaxed reveal-up stagger-2 text-pretty">
                Photographers upload the shoot once. Guests join by QR pass, verify consent with a selfie, and receive only the frames they appear in.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 reveal-up stagger-3">
                {user ? (
                  <Button variant="amber" size="lg" asChild>
                    <Link to={isPhotographer ? '/events' : '/join'}>
                      Open {isPhotographer ? 'Photographer Workspace' : 'Guest Portal'}
                      <ArrowRight className="w-4 h-4 ml-2" strokeWidth={1.5} />
                    </Link>
                  </Button>
                ) : (
                  <>
                    <Button variant="amber" size="lg" asChild>
                      <Link to="/signup?role=photographer">
                        <Camera className="w-4 h-4 mr-2" strokeWidth={1.5} />
                        For Photographers
                      </Link>
                    </Button>
                    <Button variant="secondary" size="lg" asChild>
                      <Link to="/signup?role=guest">
                        <Users className="w-4 h-4 mr-2" strokeWidth={1.5} />
                        For Event Guests
                      </Link>
                    </Button>
                  </>
                )}
              </div>
            </div>

            {/* Day mode: Framed darkroom camera study on warm paper */}
            {!isDark && (
              <div className="lg:col-span-5 reveal-up stagger-2">
                <div className="relative rounded-2xl border border-border bg-[#161513] overflow-hidden aspect-[4/3] group">
                  <ViewfinderCorners size="md" active />
                  <img
                    src="/hero-darkroom.jpg"
                    alt="35mm camera lens and darkroom loupe on a matte charcoal table"
                    className="w-full h-full object-cover object-right"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Product Moment: Interactive Contact Sheet -> Private Guest Roll */}
          <div className="mt-14 md:mt-16 rounded-2xl border border-border bg-surface/95 overflow-hidden reveal-up stagger-4">
            <div className="px-5 py-4 border-b border-border bg-deep flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Aperture className="w-4 h-4 text-accent shrink-0" strokeWidth={1.5} />
                <span className="text-sm font-medium text-text-primary">
                  Rohan &amp; Meera Reception
                </span>
                <span className="text-border">|</span>
                <span className="text-xs font-mono text-text-muted tabular-figures">
                  {rollMode === 'guest' ? '18 matched of 4,200 frames' : '4,200 event frames'}
                </span>
              </div>

              <div
                className="inline-flex rounded-lg bg-surface p-1 border border-border self-start sm:self-auto"
                role="tablist"
                aria-label="Preview access scope"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rollMode === 'guest'}
                  onClick={() => setRollMode('guest')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    rollMode === 'guest'
                      ? 'bg-surface-2 text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Guest roll (Ananya)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rollMode === 'full'}
                  onClick={() => setRollMode('full')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    rollMode === 'full'
                      ? 'bg-surface-2 text-text-primary shadow-[inset_0_1px_0_rgba(239,233,222,0.08)]'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Photographer roll
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6 items-stretch">
              {/* Contact Sheet Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {CONTACT_FRAMES.map((frame) => {
                  const isVisibleToGuest = rollMode === 'full' || frame.matchesAnanya
                  const isMatchedHighlight = rollMode === 'guest' && frame.matchesAnanya

                  return (
                    <div
                      key={frame.id}
                      className={`group relative rounded-xl border p-3.5 min-h-[112px] flex flex-col justify-between transition-[opacity,border-color,background-color] duration-200 ease-out ${
                        isMatchedHighlight
                          ? 'bg-surface-2 border-accent/50 opacity-100'
                          : isVisibleToGuest
                          ? 'bg-surface-2 border-border opacity-100'
                          : 'bg-deep/70 border-border/60 opacity-35'
                      }`}
                    >
                      {isMatchedHighlight && <ViewfinderCorners size="sm" active />}

                      <div className="flex items-center justify-between text-[11px] font-mono tabular-figures">
                        <span className={isMatchedHighlight ? 'text-accent' : 'text-text-muted'}>
                          #{frame.frame}
                        </span>
                        {isVisibleToGuest ? (
                          <span className="text-text-muted">{frame.time}</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-text-muted">
                            <Lock className="w-3 h-3" strokeWidth={1.5} />
                            Hidden
                          </span>
                        )}
                      </div>

                      <div>
                        <p className="text-xs font-medium text-text-primary leading-snug">
                          {isVisibleToGuest ? frame.moment : 'Restricted frame'}
                        </p>
                        <p className="text-[11px] font-mono text-text-muted mt-1">
                          {isMatchedHighlight
                            ? 'Matched to Ananya'
                            : isVisibleToGuest
                            ? 'Full shoot index'
                            : 'Blocked by RLS'}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>

              {/* Companion Guest Pass Summary */}
              <div className="rounded-xl border border-border bg-deep p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between text-xs text-text-secondary mb-3">
                    <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                      <QrCode className="w-4 h-4 text-accent" strokeWidth={1.5} />
                      Event join pass
                    </span>
                    <span className="font-mono text-text-muted">SHA-256</span>
                  </div>

                  <div className="rounded-lg bg-surface border border-border px-3 py-2.5 font-mono text-sm text-accent tracking-widest tabular-figures text-center">
                    7X9K2P4M
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed mt-3">
                    Row-level database policies isolate every guest stream. Ananya sees only frames `#004`, `#011`, and `#018` from the 4,200-photo archive.
                  </p>
                </div>

                <div className="pt-3 border-t border-border flex items-center justify-between text-xs font-mono text-text-muted tabular-figures">
                  <span>Selfies purged post-embed</span>
                  <span className="text-success">90d auto-expiry</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stepped Process Flow */}
      <section className="px-4 sm:px-6 py-20 border-b border-border bg-surface/40">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-xl mb-12">
            <p className="text-xs font-mono text-text-muted mb-2">
              Workflow
            </p>
            <h2 className="text-2xl sm:text-3xl font-medium tracking-tight text-text-primary text-pretty mb-2">
              From camera card to private guest roll
            </h2>
            <p className="text-sm text-text-secondary leading-relaxed">
              Privacy boundaries are enforced at the storage bucket and database layer before a single thumbnail loads.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-6 rounded-[14px] bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-medium text-accent mb-4 block tabular-figures">
                  01
                </span>
                <h3 className="text-base font-medium text-text-primary mb-2">
                  Create event and upload
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Upload the shoot once. Browser SHA-256 checks skip duplicates and store raw files in private buckets.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border text-xs font-mono text-text-muted tabular-figures">
                50 MB cap &middot; JPEG, PNG, WebP
              </div>
            </div>

            <div className="p-6 rounded-[14px] bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-medium text-accent mb-4 block tabular-figures">
                  02
                </span>
                <h3 className="text-base font-medium text-text-primary mb-2">
                  Share QR or join code
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Guests scan an unambiguous 8-character pass with brute-force rate limiting and host approval.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border text-xs font-mono text-text-muted">
                SHA-256 hashed pass
              </div>
            </div>

            <div className="p-6 rounded-[14px] bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-medium text-accent mb-4 block tabular-figures">
                  03
                </span>
                <h3 className="text-base font-medium text-text-primary mb-2">
                  Consent and 3 to 7 selfies
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Explicit DPDP consent is logged before vectorization. Source selfies are deleted right after matching setup.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border text-xs font-mono text-text-muted">
                Source selfies purged
              </div>
            </div>

            <div className="p-6 rounded-[14px] bg-surface border border-border flex flex-col justify-between">
              <div>
                <span className="text-2xl font-mono font-medium text-accent mb-4 block tabular-figures">
                  04
                </span>
                <h3 className="text-base font-medium text-text-primary mb-2">
                  Private photo delivery
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Guests view and download originals through short-lived signed URLs enforced by PostgreSQL row-level security.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border text-xs font-mono text-text-muted tabular-figures">
                15m signed downloads
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Audience Perspectives */}
      <section className="px-4 sm:px-6 py-20 max-w-6xl w-full mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
          <h2 className="text-2xl font-medium tracking-tight text-text-primary">
            Designed for both sides of the camera
          </h2>

          <div className="inline-flex rounded-[10px] bg-surface-2 p-1 border border-border self-start">
            <button
              type="button"
              onClick={() => setActiveTab('guest')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                activeTab === 'guest'
                  ? 'bg-accent text-accent-ink'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              For Event Guests
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('photographer')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                activeTab === 'photographer'
                  ? 'bg-accent text-accent-ink'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              For Photographers
            </button>
          </div>
        </div>

        {activeTab === 'guest' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 fade-enter">
            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <Lock className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">No public exposure</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Your face never sits in an open shared folder. You see only photos matched to your own verified vectors.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <Clock className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">Direct delivery</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  No scrolling through thousands of strangers’ candids. Approved matches appear directly in your private feed.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <Download className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">Full-resolution originals</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Download untouched camera files via signed URLs instead of compressed messaging-app forwards.
                </p>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 fade-enter">
            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <Camera className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">Upload once, done</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Drop an entire shoot with client-side SHA-256 deduplication and background 512-D face indexing.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <FileCheck2 className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">Review edge cases</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Borderline matches queue cleanly with cropped face previews so you stay in control of client delivery.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="w-9 h-9 rounded-lg bg-surface-2 border border-border flex items-center justify-center text-text-secondary mb-4">
                  <ShieldCheck className="w-4 h-4" strokeWidth={1.5} />
                </div>
                <h3 className="font-medium text-text-primary text-base mb-2">Built-in consent ledger</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Every consent grant, revocation, moderation decision, and retention window is logged and exportable.
                </p>
              </CardContent>
            </Card>
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border py-8 bg-deep text-xs text-text-muted">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-text-primary">
            <BrandMark className="w-5 h-5" />
            <span className="font-medium">Momento</span>
            <span className="text-text-muted">&middot; Private event photo delivery</span>
          </div>
          <div className="font-mono text-xs text-text-muted flex items-center gap-2">
            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>DPDP consent &middot; PostgreSQL RLS &middot; Auto-expiry</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
