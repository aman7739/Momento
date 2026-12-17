import React, { useState } from 'react'
import { ViewfinderCorners } from './ViewfinderMark'
import { OCCASION_FRAMES, type OccasionFrame } from '../lib/occasions'

interface MosaicTileProps {
  frame: OccasionFrame
  aspectClass: string
  activeId: string | null
  onSelect: (id: string | null) => void
  callOutPosition?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
}

const MosaicTile: React.FC<MosaicTileProps> = ({
  frame,
  aspectClass,
  activeId,
  onSelect,
  callOutPosition = 'bottom-left'
}) => {
  const isActive = activeId === frame.id

  const alignClasses: Record<NonNullable<MosaicTileProps['callOutPosition']>, string> = {
    'top-left': 'mt-2 lg:mt-0 lg:order-first lg:mb-2 lg:flex-row',
    'top-right': 'mt-2 lg:mt-0 lg:order-first lg:mb-2 lg:flex-row-reverse lg:text-right',
    'bottom-left': 'mt-2 flex-row',
    'bottom-right': 'mt-2 flex-row-reverse text-right'
  }

  return (
    <figure
      className="group flex flex-col"
      onMouseEnter={() => onSelect(frame.id)}
      onMouseLeave={() => onSelect(null)}
    >
      <div
        className={`relative overflow-hidden rounded-xl border bg-surface transition-colors duration-150 ease-out ${
          isActive ? 'border-accent/70' : 'border-border'
        }`}
      >
        <div className={`relative w-full ${aspectClass} overflow-hidden bg-deep`}>
          <img
            src={frame.src}
            alt={frame.alt}
            loading="lazy"
            className="w-full h-full object-cover object-center transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.02]"
          />
          <ViewfinderCorners size="sm" active={isActive} />
        </div>
      </div>

      {/* Archival Optical Callout Leader */}
      <figcaption
        className={`flex items-center justify-between gap-2 px-1 ${alignClasses[callOutPosition]}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-3 h-px shrink-0 transition-colors duration-150 ${
              isActive ? 'bg-accent' : 'bg-border'
            }`}
            aria-hidden="true"
          />
          <span className="font-mono text-[11px] text-accent tabular-figures shrink-0">
            {frame.index}
          </span>
          <span className="text-xs sm:text-[13px] font-medium text-text-primary truncate">
            {frame.label}
          </span>
        </div>
        <span className="hidden sm:inline font-mono text-[11px] text-text-muted truncate">
          {frame.meta}
        </span>
      </figcaption>
    </figure>
  )
}

export const OccasionsMosaic: React.FC = () => {
  const [activeId, setActiveId] = useState<string | null>(null)

  const byId = (id: string): OccasionFrame =>
    OCCASION_FRAMES.find((f) => f.id === id) ?? OCCASION_FRAMES[0]!

  return (
    <section
      className="px-4 sm:px-6 py-20 border-b border-border bg-bg"
      aria-labelledby="occasions-heading"
    >
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mx-auto text-center mb-12 lg:mb-16">
          <p className="text-xs font-mono text-text-muted mb-2">
            Built for every occasion
          </p>
          <h2
            id="occasions-heading"
            className="font-serif font-normal text-3xl sm:text-4xl tracking-[-0.02em] text-text-primary text-balance mb-3"
          >
            Momento fits every kind of gathering
          </h2>
          <p className="text-sm sm:text-base text-text-secondary leading-relaxed max-w-xl mx-auto text-pretty">
            From wedding aisles and convocation steps to sunrise runs and campus fests, each event keeps its own private index and untouched original downloads.
          </p>
          <div className="mt-5 mx-auto w-12 h-0.5 rounded-full bg-accent/80" aria-hidden="true" />
        </div>

        {/* Asymmetric Staggered Archival Proof Table (Desktop 4-col stepped silhouette, clean responsive stack below lg) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-5 lg:gap-4 items-start">
          {/* Column 1: Left flank — Graduations, Office, Festivities */}
          <div className="lg:col-span-3 flex flex-col gap-5 lg:pt-16">
            <MosaicTile
              frame={byId('graduations')}
              aspectClass="aspect-[4/3]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="top-left"
            />
            <MosaicTile
              frame={byId('office')}
              aspectClass="aspect-[4/3]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="bottom-left"
            />
            <MosaicTile
              frame={byId('festivities')}
              aspectClass="aspect-square"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="bottom-left"
            />
          </div>

          {/* Center & Lower Span: Birthday anchor + flanking Stage/Toasts above wide Travel anchor */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 lg:gap-4 items-end">
              {/* Rising centerpiece portrait */}
              <div className="sm:col-span-1">
                <MosaicTile
                  frame={byId('birthday')}
                  aspectClass="aspect-[3/4]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  callOutPosition="top-left"
                />
              </div>

              {/* Paired vertical stack beside centerpiece */}
              <div className="sm:col-span-1 flex flex-col gap-5 lg:gap-4">
                <MosaicTile
                  frame={byId('stage')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  callOutPosition="bottom-left"
                />
                <MosaicTile
                  frame={byId('toasts')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  callOutPosition="bottom-left"
                />
              </div>
            </div>

            {/* Wide anchor along the bottom center */}
            <MosaicTile
              frame={byId('travel')}
              aspectClass="aspect-[16/9]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="bottom-left"
            />
          </div>

          {/* Column 3: Right flank — Dream Weddings, Marathons, After-parties */}
          <div className="lg:col-span-3 flex flex-col gap-5 lg:pt-12">
            <MosaicTile
              frame={byId('weddings')}
              aspectClass="aspect-[4/3]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="top-right"
            />
            <MosaicTile
              frame={byId('marathons')}
              aspectClass="aspect-[4/3]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="bottom-right"
            />
            <MosaicTile
              frame={byId('dance')}
              aspectClass="aspect-[4/3]"
              activeId={activeId}
              onSelect={setActiveId}
              callOutPosition="bottom-right"
            />
          </div>
        </div>
      </div>
    </section>
  )
}
