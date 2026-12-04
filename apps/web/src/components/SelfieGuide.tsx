import React from 'react'
import { Sun, CheckCircle, XCircle, Sparkles, User, RefreshCw } from 'lucide-react'

export const SelfieGuide: React.FC = () => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-xs">
      <div className="p-3.5 rounded-xl bg-surface-2 border border-border/70 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-1.5 font-bold text-text-primary mb-1">
            <Sun className="w-3.5 h-3.5 text-amber-400" />
            <span>Optimal Lighting</span>
          </div>
          <p className="text-text-muted text-[11px] leading-relaxed">
            Ensure your face is evenly lit. Avoid sitting directly with strong backlights or extreme contrast shadows across your cheekbones.
          </p>
        </div>
        <div className="mt-2.5 flex items-center gap-1 text-[10px] text-success font-medium">
          <CheckCircle className="w-3 h-3 shrink-0" />
          <span>Natural daylight or front light</span>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-surface-2 border border-border/70 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-1.5 font-bold text-text-primary mb-1">
            <RefreshCw className="w-3.5 h-3.5 text-accent" />
            <span>Multi-Angle Variety</span>
          </div>
          <p className="text-text-muted text-[11px] leading-relaxed">
            Upload 3 to 7 distinct poses: 1 direct frontal, 1 angled slightly left, and 1 angled slightly right with natural expressions.
          </p>
        </div>
        <div className="mt-2.5 flex items-center gap-1 text-[10px] text-accent font-medium">
          <Sparkles className="w-3 h-3 shrink-0" />
          <span>Increases matching confidence</span>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-surface-2 border border-border/70 flex flex-col justify-between">
        <div>
          <div className="flex items-center gap-1.5 font-bold text-text-primary mb-1">
            <User className="w-3.5 h-3.5 text-text-primary" />
            <span className="font-bold">Solo View, No Obstructions</span>
          </div>
          <p className="text-text-muted text-[11px] leading-relaxed">
            Upload solo selfies only (1 face per photo) without sunglasses, hats, or masks so another person&rsquo;s face is never enrolled by mistake.
          </p>
        </div>
        <div className="mt-2.5 flex items-center gap-1 text-[10px] text-danger font-medium">
          <XCircle className="w-3 h-3 shrink-0" />
          <span>1 face per selfie &bull; no glasses</span>
        </div>
      </div>
    </div>
  )
}
