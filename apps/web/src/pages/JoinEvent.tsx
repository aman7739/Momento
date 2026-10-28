import { useState } from 'react'
import { KeyRound, ShieldAlert, ArrowRight, Sparkles } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

export function JoinEvent() {
  const { profile } = useAuth()
  const [code, setCode] = useState('')

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault()
    alert(`Day 5 Feature: Joining event with code ${code}`)
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-12">
      <div className="bg-surface border border-border rounded-2xl p-8 shadow-2xl">
        <div className="w-12 h-12 rounded-xl bg-accent/20 border border-accent/30 text-accent flex items-center justify-center mx-auto mb-4">
          <KeyRound className="w-6 h-6" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-center text-text-primary mb-2">
          Join Event Photo Gallery
        </h1>
        <p className="text-sm text-text-muted text-center max-w-sm mx-auto mb-8">
          Hello {profile?.display_name || 'Guest'}. Enter the 8-character invitation code provided by the event photographer.
        </p>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-text-muted uppercase tracking-wider mb-2">
              Event Code
            </label>
            <input
              type="text"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. A7X9K2P4"
              className="w-full text-center tracking-widest font-mono text-xl py-3 px-4 rounded-xl bg-surface-2 border border-border text-text-primary placeholder:text-text-muted/40 uppercase focus:outline-none focus:border-accent transition-colors"
            />
          </div>

          <button
            type="submit"
            disabled={code.length < 8}
            className="w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-white font-medium text-sm transition-all flex items-center justify-center gap-2 shadow-sm disabled:opacity-40"
          >
            <span>Request to Join</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-8 p-4 rounded-xl bg-surface-2/60 border border-border flex items-start gap-3 text-xs text-text-muted">
          <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" />
          <p leading-relaxed>
            <span className="font-semibold text-text-primary">Privacy Note:</span> After the photographer accepts your membership, you will be prompted for explicit biometric consent before uploading selfies to discover your photos.
          </p>
        </div>

        <div className="mt-4 text-center">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-accent">
            <Sparkles className="w-3.5 h-3.5" />
            Day 5 Feature: Code verification & rate limiting
          </span>
        </div>
      </div>
    </div>
  )
}
