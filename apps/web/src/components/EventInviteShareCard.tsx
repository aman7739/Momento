import React, { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Link2, QrCode, Share2, KeyRound } from 'lucide-react'
import { Button } from './ui/button'

export function getInviteShareUrl(plainCode: string): string {
  const browserOrigin =
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? window.location.origin
      : undefined
  const configuredOrigin = import.meta.env.VITE_APP_URL as string | undefined
  const origin =
    browserOrigin ||
    (configuredOrigin && configuredOrigin.trim()) ||
    'https://momento-e.vercel.app'
  return `${origin.replace(/\/$/, '')}/join?code=${encodeURIComponent(plainCode)}`
}

export function saveSessionInviteCode(eventId: string, plainCode: string): void {
  try {
    sessionStorage.setItem(`momento_invite_code_${eventId}`, plainCode)
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getSessionInviteCode(eventId: string): string | null {
  try {
    return sessionStorage.getItem(`momento_invite_code_${eventId}`)
  } catch {
    return null
  }
}

interface EventInviteShareCardProps {
  eventName: string
  plainCode: string
  compact?: boolean
}

export const EventInviteShareCard: React.FC<EventInviteShareCardProps> = ({
  eventName,
  plainCode,
  compact = false
}) => {
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedCode, setCopiedCode] = useState(false)

  const shareUrl = getInviteShareUrl(plainCode)
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedLink(true)
      setTimeout(() => setCopiedLink(false), 2500)
    } catch (err) {
      console.error('Failed to copy link:', err)
    }
  }

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(plainCode)
      setCopiedCode(true)
      setTimeout(() => setCopiedCode(false), 2500)
    } catch (err) {
      console.error('Failed to copy code:', err)
    }
  }

  const handleNativeShare = async () => {
    if (!canNativeShare) return
    try {
      await navigator.share({
        title: `Join ${eventName} on Momento`,
        text: `Use code ${plainCode} or open this link to find your photos from ${eventName}:`,
        url: shareUrl
      })
    } catch {
      // User cancelled share sheet
    }
  }

  return (
    <div className="my-6 p-5 sm:p-6 rounded-2xl bg-surface-2 border border-amber-500/30 space-y-5">
      {/* Primary QR Code Section */}
      <div className="flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-amber-400 font-semibold mb-3">
          <QrCode className="w-3.5 h-3.5" />
          <span>Guest Event QR Pass</span>
        </div>

        <div className="bg-white p-4 rounded-2xl shadow-lg border border-white/20">
          <QRCodeSVG
            value={shareUrl}
            size={compact ? 168 : 200}
            level="M"
            bgColor="#ffffff"
            fgColor="#111827"
          />
        </div>

        <p className="text-xs text-text-muted mt-3 max-w-xs leading-relaxed">
          Guests can scan this QR code with their phone camera to open &ldquo;{eventName}&rdquo; directly.
        </p>
      </div>

      {/* Shareable Link & Copy Code Options Below QR */}
      <div className="space-y-3 pt-4 border-t border-border/70">
        {/* Shareable Link */}
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted block mb-1.5">
            Shareable Invite Link
          </span>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-xl bg-surface border border-border text-xs font-mono text-text-primary min-w-0">
              <Link2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate select-all">{shareUrl}</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant={copiedLink ? 'default' : 'amber'}
                size="sm"
                onClick={handleCopyLink}
                className="flex-1 sm:flex-initial"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 mr-1.5" />
                    Copy Link
                  </>
                )}
              </Button>

              {canNativeShare && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleNativeShare}
                  title="Share invite link"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  Share
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Copy Code Option */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface border border-border/80">
          <div className="flex items-center gap-2 text-xs">
            <KeyRound className="w-3.5 h-3.5 text-text-muted shrink-0" />
            <span className="text-text-muted">Invite Code:</span>
            <code className="font-mono font-bold tracking-widest text-amber-400 select-all">
              {plainCode}
            </code>
          </div>

          <Button
            type="button"
            variant={copiedCode ? 'default' : 'outline'}
            size="sm"
            onClick={handleCopyCode}
            className="text-xs"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5 mr-1.5" />
                Code Copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 mr-1.5" />
                Copy Code
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
