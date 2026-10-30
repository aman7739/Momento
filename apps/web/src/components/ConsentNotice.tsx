import React from 'react'
import { ShieldCheck, Lock, Trash2, UserCheck, AlertTriangle } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardDescription } from './ui/card'
import { Badge } from './ui/badge'

export interface ConsentNoticeProps {
  consented: boolean
  onConsentChange: (consented: boolean) => void
  noticeVersion?: string
  disabled?: boolean
}

export const ConsentNotice: React.FC<ConsentNoticeProps> = ({
  consented,
  onConsentChange,
  noticeVersion = '1.0',
  disabled = false
}) => {
  return (
    <Card className="bg-surface border-border p-6 sm:p-8 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-32 h-32 bg-accent/5 rounded-full blur-3xl pointer-events-none" />

      <CardHeader className="p-0 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-success/15 border border-success/30 flex items-center justify-center text-success">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <CardTitle className="text-base sm:text-lg">
              DPDP Biometric Processing Notice
            </CardTitle>
          </div>
          <Badge variant="outline" className="font-mono text-[10px] text-amber-400 border-amber-500/30">
            NOTICE v{noticeVersion}
          </Badge>
        </div>
        <CardDescription className="text-xs sm:text-sm text-text-muted">
          Under the Digital Personal Data Protection Act (DPDP), your explicit consent is strictly required before any biometric facial landmark extraction occurs.
        </CardDescription>
      </CardHeader>

      {/* Structured Legal & Privacy Notice Elements */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
        <div className="p-3.5 rounded-xl bg-surface-2/90 border border-border/80 text-xs">
          <div className="flex items-center gap-2 font-bold text-text-primary mb-1">
            <UserCheck className="w-3.5 h-3.5 text-accent" />
            <span>Specific Purpose</span>
          </div>
          <p className="text-text-muted leading-relaxed text-[11px]">
            Reference selfies are processed exclusively to recognize your face in photos taken by the verified event photographer.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface-2/90 border border-border/80 text-xs">
          <div className="flex items-center gap-2 font-bold text-text-primary mb-1">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>Private Distribution</span>
          </div>
          <p className="text-text-muted leading-relaxed text-[11px]">
            Photos you appear in are delivered exclusively to your private gallery via signed, time-limited URLs. No other guest can see your matches.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface-2/90 border border-border/80 text-xs">
          <div className="flex items-center gap-2 font-bold text-text-primary mb-1">
            <Trash2 className="w-3.5 h-3.5 text-success" />
            <span>Selfie Purge Guarantee</span>
          </div>
          <p className="text-text-muted leading-relaxed text-[11px]">
            Per C-PRIV-02 & ADR-007, raw selfie files are automatically purged from storage immediately after generating 512-dimensional vector embeddings.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-surface-2/90 border border-border/80 text-xs">
          <div className="flex items-center gap-2 font-bold text-text-primary mb-1">
            <AlertTriangle className="w-3.5 h-3.5 text-warning" />
            <span>Right to Revoke</span>
          </div>
          <p className="text-text-muted leading-relaxed text-[11px]">
            You retain the unconditional right to withdraw consent anytime. Revocation instantly purges all embeddings and matched associations.
          </p>
        </div>
      </div>

      {/* Explicit Consent Affirmation Box */}
      <div className="p-4 rounded-xl bg-surface-2 border border-accent/20">
        <label
          htmlFor="consent-checkbox"
          className="flex items-start gap-3.5 cursor-pointer select-none"
        >
          <input
            id="consent-checkbox"
            type="checkbox"
            checked={consented}
            disabled={disabled}
            onChange={(e) => onConsentChange(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-border text-accent focus:ring-accent accent-accent cursor-pointer disabled:opacity-50"
          />
          <span className="text-xs text-text-primary leading-relaxed font-medium">
            I give explicit, informed consent for FaceFind to generate 512-dimensional facial landmark embeddings from my reference selfies for automated photo discovery. I acknowledge notice version {noticeVersion} and understand my raw selfie photos will be permanently deleted after vectorization.
          </span>
        </label>
      </div>
    </Card>
  )
}
