import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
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
import { BiometricMatrixCanvas } from '../components/BiometricMatrixCanvas'
import { OccasionsMosaic } from '../components/OccasionsMosaic'
import { LeadCaptureSection } from '../components/LeadCaptureSection'

type RollMode = 'ananya' | 'kabir' | 'full'

interface FaceBox {
  left: string
  top: string
  width: string
  height: string
  score: string
}

interface SampleFrame {
  id: string
  frame: string
  src: string
  moment: string
  time: string
  facesCount: number
  ananyaBox?: FaceBox
  kabirBox?: FaceBox
}

const CONTACT_FRAMES: SampleFrame[] = [
  {
    id: 'f1',
    frame: '004',
    src: '/samples/frame-entrance.jpg',
    moment: 'Bridal entrance, south aisle',
    time: '18:12',
    facesCount: 9,
    ananyaBox: { left: '44%', top: '16%', width: '13%', height: '24%', score: '98.4%' }
  },
  {
    id: 'f2',
    frame: '007',
    src: '/samples/frame-stage.jpg',
    moment: 'Acoustic trio on courtyard stage',
    time: '18:29',
    facesCount: 5
  },
  {
    id: 'f3',
    frame: '011',
    src: '/samples/frame-toast.jpg',
    moment: 'Toast at table four',
    time: '19:04',
    facesCount: 2
  },
  {
    id: 'f4',
    frame: '014',
    src: '/samples/frame-steps.jpg',
    moment: 'Stone steps, cocktail hour',
    time: '19:22',
    facesCount: 4,
    kabirBox: { left: '44%', top: '17%', width: '15%', height: '26%', score: '98.1%' }
  },
  {
    id: 'f5',
    frame: '018',
    src: '/samples/frame-portrait.jpg',
    moment: 'Portrait by lantern steps',
    time: '19:48',
    facesCount: 1,
    ananyaBox: { left: '55%', top: '9%', width: '15%', height: '25%', score: '97.8%' }
  },
  {
    id: 'f6',
    frame: '023',
    src: '/samples/frame-dance.jpg',
    moment: 'Reception courtyard dance',
    time: '20:35',
    facesCount: 11,
    kabirBox: { left: '53%', top: '38%', width: '11%', height: '19%', score: '94.6%' }
  }
]

export const Landing: React.FC = () => {
  const { user, isPhotographer } = useAuth()
  const theme = useThemeStore((s) => s.theme)
  const isDark = theme === 'dark'
  const [activeTab, setActiveTab] = useState<'guest' | 'photographer'>('guest')
  const [rollMode, setRollMode] = useState<RollMode>('ananya')

  const visibleCount =
    rollMode === 'full'
      ? CONTACT_FRAMES.length
      : CONTACT_FRAMES.filter((f) => (rollMode === 'ananya' ? Boolean(f.ananyaBox) : Boolean(f.kabirBox))).length

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] bg-bg text-text-primary selection:bg-accent/25">
      {/* Hero with Darkroom / Daylight Studio Scene */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 pointer-events-none select-none" aria-hidden="true">
          <img
            src={isDark ? '/hero-darkroom.jpg' : '/hero-day.jpg'}
            alt=""
            className={`w-full h-full object-cover object-right transition-opacity duration-200 ease-out ${
              isDark ? 'opacity-80' : 'opacity-95'
            }`}
          />
          <div
            className="absolute inset-0"
            style={{
              background: isDark
                ? 'linear-gradient(90deg, #161513 0%, rgba(22,21,19,0.92) 42%, rgba(22,21,19,0.45) 75%, rgba(22,21,19,0.72) 100%), linear-gradient(180deg, rgba(22,21,19,0.4) 0%, rgba(22,21,19,0) 35%, #161513 100%)'
                : 'linear-gradient(90deg, #F7F4EE 0%, rgba(247,244,238,0.9) 46%, rgba(247,244,238,0.12) 74%, rgba(247,244,238,0.35) 100%), linear-gradient(180deg, rgba(247,244,238,0.35) 0%, rgba(247,244,238,0) 30%, #F7F4EE 100%)'
            }}
          />
        </div>

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-16 md:pt-24 md:pb-20">
          <div className="max-w-2xl">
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

          {/* Product Moment: Interactive Contact Sheet -> Private Guest Roll */}
          <div className="mt-14 md:mt-16 rounded-2xl border border-border bg-surface overflow-hidden reveal-up stagger-4">
            <div className="px-5 py-4 border-b border-border bg-deep flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Aperture className="w-4 h-4 text-accent shrink-0" strokeWidth={1.5} />
                <span className="text-sm font-medium text-text-primary">
                  Rohan &amp; Meera Reception
                </span>
                <span className="text-border">|</span>
                <span className="text-xs font-mono text-text-muted tabular-figures">
                  {rollMode === 'full'
                    ? '6 of 6 frames · Full shoot'
                    : `${visibleCount} matched · ${CONTACT_FRAMES.length - visibleCount} masked by RLS`}
                </span>
              </div>

              <div
                className="inline-flex flex-wrap rounded-lg bg-surface p-1 border border-border self-start sm:self-auto gap-0.5"
                role="tablist"
                aria-label="Preview access scope"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rollMode === 'ananya'}
                  onClick={() => setRollMode('ananya')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    rollMode === 'ananya'
                      ? 'bg-surface-2 text-text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Ananya
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rollMode === 'kabir'}
                  onClick={() => setRollMode('kabir')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    rollMode === 'kabir'
                      ? 'bg-surface-2 text-text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Kabir
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rollMode === 'full'}
                  onClick={() => setRollMode('full')}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-[background-color,color] duration-150 ease-out cursor-pointer ${
                    rollMode === 'full'
                      ? 'bg-surface-2 text-text-primary shadow-sm'
                      : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  Photographer roll
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-[1fr_308px] gap-6 items-stretch">
              {/* Contact Sheet Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {CONTACT_FRAMES.map((frame) => {
                  const matchedBox =
                    rollMode === 'ananya'
                      ? frame.ananyaBox
                      : rollMode === 'kabir'
                      ? frame.kabirBox
                      : undefined
                  const isVisibleToGuest = rollMode === 'full' || Boolean(matchedBox)
                  const isMatchedHighlight = rollMode !== 'full' && Boolean(matchedBox)

                  return (
                    <div
                      key={frame.id}
                      className={`group rounded-xl border p-3 flex flex-col justify-between transition-[opacity,border-color,background-color] duration-200 ease-out ${
                        isMatchedHighlight
                          ? 'bg-surface-2 border-accent/60'
                          : isVisibleToGuest
                          ? 'bg-surface-2 border-border'
                          : 'bg-surface border-border'
                      }`}
                    >
                      <div className="relative aspect-[16/9] rounded-lg overflow-hidden bg-deep mb-2.5 border border-border/70">
                        {isVisibleToGuest ? (
                          <>
                            <img
                              src={frame.src}
                              alt={frame.moment}
                              loading="lazy"
                              className="w-full h-full object-cover"
                            />
                            {isMatchedHighlight && <ViewfinderCorners size="sm" active />}
                            {matchedBox && (
                              <div
                                style={{
                                  left: matchedBox.left,
                                  top: matchedBox.top,
                                  width: matchedBox.width,
                                  height: matchedBox.height
                                }}
                                className="absolute border border-[#E5A032] bg-[#E5A032]/10 rounded-sm pointer-events-none transition-opacity duration-200"
                              >
                                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -bottom-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 bg-[#12110F]/95 text-[#E5A032] text-[9px] font-mono rounded whitespace-nowrap tabular-figures">
                                  {matchedBox.score}
                                </span>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <BiometricMatrixCanvas src={frame.src} isDark={isDark} />
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface/90 border border-border text-[10px] font-mono text-text-secondary">
                                <Lock className="w-3 h-3" strokeWidth={1.5} />
                                Encrypted
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="px-0.5">
                        <div className="flex items-center justify-between text-[11px] font-mono tabular-figures mb-1">
                          <span className={isMatchedHighlight ? 'text-accent font-medium' : 'text-text-muted'}>
                            #{frame.frame}
                          </span>
                          <span className="text-text-muted tabular-figures">
                            {isVisibleToGuest
                              ? matchedBox
                                ? `${matchedBox.score} match`
                                : `${frame.facesCount} ${frame.facesCount === 1 ? 'face' : 'faces'}`
                              : frame.time}
                          </span>
                        </div>

                        <p className="text-xs font-medium text-text-primary leading-snug truncate">
                          {isVisibleToGuest ? frame.moment : 'Restricted frame'}
                        </p>
                        <p className="text-[11px] font-mono text-text-muted mt-0.5">
                          {isMatchedHighlight
                            ? `Visible to ${rollMode === 'ananya' ? 'Ananya' : 'Kabir'}`
                            : isVisibleToGuest
                            ? 'Photographer archive'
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

                  {/* Mini QR + Code Card */}
                  <div className="rounded-xl bg-surface border border-border p-3 flex items-center gap-3.5 mb-4">
                    <div className="p-2 rounded-lg bg-[#EFE9DE] border border-border shrink-0">
                      <QRCodeSVG
                        value="https://momento-e.vercel.app/join?code=7X9K2P4M"
                        size={64}
                        level="M"
                        bgColor="#EFE9DE"
                        fgColor="#12110F"
                      />
                    </div>
                    <div className="min-w-0">
                      <span className="text-[11px] text-text-muted block">Pass code</span>
                      <code className="font-mono text-base font-medium text-accent tracking-widest tabular-figures block">
                        7X9K2P4M
                      </code>
                      <span className="text-[11px] font-mono text-text-secondary block mt-0.5">
                        {rollMode === 'full'
                          ? 'Host scope: All'
                          : `Scoped: ${rollMode === 'ananya' ? 'Ananya' : 'Kabir'}`}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-text-secondary leading-relaxed">
                    {rollMode === 'full'
                      ? 'The photographer indexes the entire shoot once in private storage. Guests never see the raw bucket.'
                      : rollMode === 'ananya'
                      ? 'Ananya unlocks only #004 and #018 from the shoot. All unmatched frames stay hidden behind row-level security.'
                      : 'Kabir unlocks only #014 and #023 from the shoot. Other guests’ portraits remain encrypted from his session.'}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-border text-[11px] font-mono text-text-muted tabular-figures">
                  <div className="flex items-center justify-between">
                    <span>Biometric space</span>
                    <span className="text-text-primary">512-D cosine</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Source selfies</span>
                    <span className="text-success">Purged post-embed</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Retention policy</span>
                    <span className="text-text-primary">90d auto-expiry</span>
                  </div>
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
                  Upload or link Drive folder
                </h3>
                <p className="text-xs sm:text-sm text-text-secondary leading-relaxed">
                  Upload files with SHA-256 deduplication or paste a Google Drive folder link with zero original storage cost.
                </p>
              </div>
              <div className="mt-6 pt-3 border-t border-border text-xs font-mono text-text-muted tabular-figures">
                50 MB cap &middot; JPEG, PNG, WebP, HEIC, RAW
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

      {/* Event Occasions Editorial Mosaic */}
      <OccasionsMosaic />

      {/* Client Lead Capture Showcase */}
      <LeadCaptureSection />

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
                <h3 className="font-medium text-text-primary text-base mb-2">Upload or link Drive once</h3>
                <p className="text-sm text-text-secondary leading-relaxed">
                  Drop JPEG, PNG, WebP, HEIC, or Camera RAW files—or link a Google Drive folder with zero original storage cost.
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
