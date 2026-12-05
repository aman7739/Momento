import React from 'react'
import { Sun, CheckCircle, XCircle, Aperture, User, RefreshCw } from 'lucide-react'

export const SelfieGuide: React.FC = () => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-xs">
      <div className="p-4 rounded-xl bg-surface-2 border border-border flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 font-medium text-text-primary mb-1.5">
            <Sun className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
            <span>Optimal Lighting</span>
          </div>
          <p className="text-text-secondary leading-relaxed">
            Ensure your face is evenly lit. Avoid strong backlights or heavy contrast shadows across your cheekbones.
          </p>
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-xs text-success">
          <CheckCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span>Natural daylight or front light</span>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-surface-2 border border-border flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 font-medium text-text-primary mb-1.5">
            <RefreshCw className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
            <span>Multi-Angle Variety</span>
          </div>
          <p className="text-text-secondary leading-relaxed">
            Upload 3 to 7 distinct poses: 1 direct frontal, 1 angled slightly left, and 1 angled slightly right with natural expressions.
          </p>
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-xs text-accent">
          <Aperture className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span>Increases matching confidence</span>
        </div>
      </div>

      <div className="p-4 rounded-xl bg-surface-2 border border-border flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-2 font-medium text-text-primary mb-1.5">
            <User className="w-4 h-4 text-text-secondary" strokeWidth={1.5} />
            <span>Solo View, No Obstructions</span>
          </div>
          <p className="text-text-secondary leading-relaxed">
            Upload solo selfies only (1 face per photo) without sunglasses, hats, or masks so another person&rsquo;s face is never enrolled by mistake.
          </p>
        </div>
        <div className="mt-3 flex items-center gap-1.5 text-xs text-danger">
          <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.5} />
          <span>1 face per selfie &middot; no glasses</span>
        </div>
      </div>
    </div>
  )
}
