import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Sparkles,
  Download,
  ShieldCheck,
  EyeOff,
  AlertTriangle,
  Camera,
  Trash2
} from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Badge } from '../components/ui/badge'
import { Dialog, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '../components/ui/dialog'

interface MockPhoto {
  id: string
  aspectRatio: string
  caption: string
  timestamp: string
  confidence: number
}

const SAMPLE_MATCHES: MockPhoto[] = [
  {
    id: 'photo-1',
    aspectRatio: 'aspect-[4/3]',
    caption: 'Candid conversation during the evening toast',
    timestamp: '08:42 PM',
    confidence: 0.94
  },
  {
    id: 'photo-2',
    aspectRatio: 'aspect-[3/4]',
    caption: 'Celebration portrait by the main stage',
    timestamp: '09:15 PM',
    confidence: 0.91
  },
  {
    id: 'photo-3',
    aspectRatio: 'aspect-[16/9]',
    caption: 'Group table laughter and celebration',
    timestamp: '09:38 PM',
    confidence: 0.88
  },
  {
    id: 'photo-4',
    aspectRatio: 'aspect-square',
    caption: 'Entering the reception hall',
    timestamp: '07:55 PM',
    confidence: 0.96
  },
  {
    id: 'photo-5',
    aspectRatio: 'aspect-[4/5]',
    caption: 'Dance floor celebration moment',
    timestamp: '10:20 PM',
    confidence: 0.89
  },
  {
    id: 'photo-6',
    aspectRatio: 'aspect-[4/3]',
    caption: 'Farewell courtyard gather',
    timestamp: '11:05 PM',
    confidence: 0.93
  }
]

export const MyPhotos: React.FC = () => {
  const [photos, setPhotos] = useState<MockPhoto[]>(SAMPLE_MATCHES)
  const [selectedPhoto, setSelectedPhoto] = useState<MockPhoto | null>(null)
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false)
  const [withdrawn, setWithdrawn] = useState(false)

  const handleReportMatch = (id: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== id))
    setSelectedPhoto(null)
  }

  const handleWithdrawConsent = () => {
    setWithdrawn(true)
    setPhotos([])
    setWithdrawModalOpen(false)
  }

  if (withdrawn) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <Card className="bg-surface border-border p-8 shadow-xl">
          <div className="w-12 h-12 rounded-2xl bg-danger/15 border border-danger/30 text-danger flex items-center justify-center mx-auto mb-4">
            <Trash2 className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-text-primary mb-2">Consent Withdrawn</h2>
          <p className="text-xs sm:text-sm text-text-muted mb-6 leading-relaxed">
            Your facial vectors and all associated match references have been permanently deleted from our database.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/join">Join Another Event</Link>
          </Button>
        </Card>
      </div>
    )
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 md:py-12">
      {/* Stream Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-amber-400">PRIVATE DISCOVERY STREAM</span>
            <span className="text-border">&bull;</span>
            <Badge variant="success" className="text-[10px]">
              RLS VERIFIED
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary">
            My Matched Photos
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-0.5">
            Only you can view these photos. Unmatched event guests cannot access your stream.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
          <Badge variant="amber" className="text-xs py-1 px-3">
            <Sparkles className="w-3.5 h-3.5 mr-1" />
            {photos.length} Matches Found
          </Badge>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setWithdrawModalOpen(true)}
            className="text-xs text-text-muted hover:text-danger"
          >
            Withdraw Consent
          </Button>
        </div>
      </div>

      {/* Privacy Guarantee Pill */}
      <div className="mb-8 p-4 rounded-2xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-text-muted">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-success shrink-0" />
          <span>
            Downloads use short-lived 15-minute signed URLs. Original raw files remain in encrypted private storage.
          </span>
        </div>
        <span className="font-mono text-[11px] text-text-muted shrink-0">
          AUTO-EXPIRES IN 90 DAYS
        </span>
      </div>

      {/* Photo Stream Grid */}
      {photos.length === 0 ? (
        <Card className="p-12 text-center bg-surface border-border">
          <Camera className="w-12 h-12 text-text-muted/50 mx-auto mb-3" />
          <h3 className="font-bold text-text-primary text-base mb-1">No matched photos</h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto mb-6">
            The photographer has not uploaded photos containing your face, or matching jobs are still running.
          </p>
          <Button variant="outline" size="sm" asChild>
            <Link to="/join">Check Joined Events</Link>
          </Button>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
          {photos.map((item, index) => (
            <Card
              key={item.id}
              className="bg-surface border-border overflow-hidden group hover:border-accent/50 transition-all flex flex-col justify-between shadow-sm"
            >
              <div
                onClick={() => setSelectedPhoto(item)}
                className={`w-full ${item.aspectRatio} bg-gradient-to-br from-surface-2 to-surface flex flex-col items-center justify-center p-6 relative cursor-pointer overflow-hidden`}
              >
                {/* Simulated Lens Focal Framing */}
                <div className="absolute inset-4 border border-dashed border-border/40 rounded-xl pointer-events-none group-hover:border-accent/40 transition-colors" />
                <Camera className="w-10 h-10 text-text-muted/40 group-hover:text-amber-400 group-hover:scale-110 transition-all duration-300" />
                <span className="text-[10px] font-mono text-text-muted mt-2">
                  PHOTO #{index + 1} &bull; {item.timestamp}
                </span>

                <div className="absolute top-3 right-3 opacity-0 group-hover:opacity-100 transition-opacity">
                  <Badge variant="amber" className="text-[10px] font-mono">
                    {Math.round(item.confidence * 100)}% Match
                  </Badge>
                </div>
              </div>

              <div className="p-4 flex items-center justify-between gap-2 border-t border-border/70">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-text-primary truncate">
                    {item.caption}
                  </p>
                  <p className="text-[10px] font-mono text-text-muted">
                    High Resolution (Original)
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="amber"
                    size="icon"
                    className="h-8 w-8 min-h-[32px] min-w-[32px]"
                    title="Download high-resolution photo"
                    aria-label={`Download photo ${index + 1}`}
                    onClick={() => {
                      alert(`Downloading photo #${index + 1} with 15-minute signed URL...`)
                    }}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Photo Detail Modal */}
      {selectedPhoto && (
        <Dialog open={!!selectedPhoto} onClose={() => setSelectedPhoto(null)}>
          <DialogHeader>
            <DialogTitle>Matched Event Photo</DialogTitle>
            <DialogDescription>
              Captured at {selectedPhoto.timestamp} with {Math.round(selectedPhoto.confidence * 100)}% facial vector similarity.
            </DialogDescription>
          </DialogHeader>

          <div className={`w-full ${selectedPhoto.aspectRatio} bg-surface-2 rounded-xl flex items-center justify-center border border-border mb-4`}>
            <Camera className="w-12 h-12 text-amber-400/80" />
          </div>

          <p className="text-xs text-text-muted mb-4">{selectedPhoto.caption}</p>

          <DialogFooter className="flex flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleReportMatch(selectedPhoto.id)}
              className="text-xs text-text-muted hover:text-danger"
            >
              <EyeOff className="w-3.5 h-3.5 mr-1" />
              Not Me (Remove Match)
            </Button>
            <Button
              variant="amber"
              size="sm"
              onClick={() => {
                alert('Generating high-resolution download link...')
                setSelectedPhoto(null)
              }}
            >
              <Download className="w-3.5 h-3.5 mr-1" />
              Download High-Res
            </Button>
          </DialogFooter>
        </Dialog>
      )}

      {/* Consent Withdrawal Confirmation Modal */}
      {withdrawModalOpen && (
        <Dialog open={withdrawModalOpen} onClose={() => setWithdrawModalOpen(false)}>
          <DialogHeader>
            <DialogTitle className="text-danger flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-danger" />
              Withdraw Biometric Consent?
            </DialogTitle>
            <DialogDescription>
              This is a permanent DPDP privacy action. Your facial vector embeddings will be immediately purged, and you will lose access to all matched photos from this event.
            </DialogDescription>
          </DialogHeader>

          <DialogFooter>
            <Button variant="ghost" size="sm" onClick={() => setWithdrawModalOpen(false)}>
              Keep Consent
            </Button>
            <Button variant="destructive" size="sm" onClick={handleWithdrawConsent}>
              Confirm Permanent Deletion
            </Button>
          </DialogFooter>
        </Dialog>
      )}
    </div>
  )
}
