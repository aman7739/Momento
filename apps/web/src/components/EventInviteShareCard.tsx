import React, { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Link2, QrCode, Share2, KeyRound } from 'lucide-react'
import { Button } from './ui/button'
import { getInviteShareUrl } from '../lib/inviteShare'
import { ViewfinderCorners } from './ViewfinderMark'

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
    <div className="my-6 p-5 sm:p-6 rounded-2xl bg-surface-2 border border-border space-y-5">
      {/* Primary QR Code Section */}
      <div className="flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-1.5 text-xs font-mono text-accent mb-3">
          <QrCode className="w-4 h-4" strokeWidth={1.5} />
          <span>Guest event QR pass</span>
        </div>

        <div className="relative p-4 rounded-xl bg-[#EFE9DE] border border-border group">
          <ViewfinderCorners size="sm" active />
          <QRCodeSVG
            value={shareUrl}
            size={compact ? 168 : 196}
            level="M"
            bgColor="#EFE9DE"
            fgColor="#12110F"
          />
        </div>

        <p className="text-xs sm:text-sm text-text-secondary mt-3 max-w-xs leading-relaxed">
          Guests scan this QR code with their phone camera to open &ldquo;{eventName}&rdquo; directly.
        </p>
      </div>

      {/* Shareable Link & Copy Code Options */}
      <div className="space-y-3 pt-4 border-t border-border">
        <div>
          <span className="text-xs font-mono text-text-muted block mb-1.5">
            Shareable invite link
          </span>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-[10px] bg-surface border border-border text-xs font-mono text-text-primary min-w-0">
              <Link2 className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.5} />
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
                    <Check className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                    Link Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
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
                  <Share2 className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                  Share
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 rounded-[10px] bg-surface border border-border">
          <div className="flex items-center gap-2 text-xs">
            <KeyRound className="w-4 h-4 text-text-muted shrink-0" strokeWidth={1.5} />
            <span className="text-text-secondary">Invite code:</span>
            <code className="font-mono font-medium tracking-widest text-accent select-all tabular-figures">
              {plainCode}
            </code>
          </div>

          <Button
            type="button"
            variant={copiedCode ? 'default' : 'outline'}
            size="sm"
            onClick={handleCopyCode}
          >
            {copiedCode ? (
              <>
                <Check className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                Code Copied
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 mr-1.5" strokeWidth={1.5} />
                Copy Code
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
