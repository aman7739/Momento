export default function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 bg-bg text-text-primary">
      <div className="max-w-md w-full bg-surface border border-border rounded-xl p-8 shadow-2xl text-center">
        <div className="w-12 h-12 rounded-lg bg-accent/20 text-accent flex items-center justify-center mx-auto mb-4 font-bold text-xl">
          FF
        </div>
        <h1 className="text-2xl font-bold tracking-tight mb-2">FaceFind</h1>
        <p className="text-sm text-text-muted mb-6">
          Private, consent-based event photo discovery platform.
        </p>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-2 border border-border text-xs font-mono text-accent">
          <span className="w-2 h-2 rounded-full bg-success animate-pulse"></span>
          Day 1: Scaffold Initialized
        </div>
      </div>
    </div>
  )
}
