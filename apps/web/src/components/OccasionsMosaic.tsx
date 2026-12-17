import React, { useState } from 'react'
import { ViewfinderCorners } from './ViewfinderMark'
import { OCCASION_FRAMES, type OccasionFrame } from '../lib/occasions'

type ArrowDirection =
  | 'down-right'
  | 'down-left'
  | 'down'
  | 'right'
  | 'left'
  | 'up-left'
  | 'up-right'
  | 'up'

interface CalloutArrowProps {
  direction: ArrowDirection
  accent?: boolean
}

const CalloutArrow: React.FC<CalloutArrowProps> = ({ direction, accent = false }) => {
  const colorClass = accent ? 'text-accent' : 'text-text-secondary'

  const paths: Record<ArrowDirection, { d: string; head: string; viewBox: string; cls: string }> = {
    'down-right': {
      viewBox: '0 0 36 28',
      d: 'M4 6 C14 3, 24 8, 28 22',
      head: 'M21 19 L28 23 L31 15',
      cls: 'w-8 h-7'
    },
    'down-left': {
      viewBox: '0 0 36 28',
      d: 'M32 6 C22 3, 12 8, 8 22',
      head: 'M5 15 L8 23 L15 19',
      cls: 'w-8 h-7'
    },
    down: {
      viewBox: '0 0 28 32',
      d: 'M15 3 C9 11, 18 19, 13 28',
      head: 'M8 22 L13 29 L19 23',
      cls: 'w-6 h-7'
    },
    right: {
      viewBox: '0 0 40 24',
      d: 'M3 14 C12 7, 22 18, 35 12',
      head: 'M29 7 L36 12 L30 18',
      cls: 'w-9 h-5'
    },
    left: {
      viewBox: '0 0 40 24',
      d: 'M37 12 C27 18, 17 6, 5 12',
      head: 'M11 7 L4 12 L10 18',
      cls: 'w-9 h-5'
    },
    'up-left': {
      viewBox: '0 0 36 30',
      d: 'M30 24 C29 12, 20 6, 8 8',
      head: 'M14 3 L7 8 L13 14',
      cls: 'w-8 h-7'
    },
    'up-right': {
      viewBox: '0 0 36 30',
      d: 'M6 24 C7 12, 16 6, 28 8',
      head: 'M23 14 L29 8 L22 3',
      cls: 'w-8 h-7'
    },
    up: {
      viewBox: '0 0 28 32',
      d: 'M13 28 C19 19, 10 12, 15 4',
      head: 'M9 10 L15 3 L20 10',
      cls: 'w-6 h-7'
    }
  }

  const spec = paths[direction]

  return (
    <svg
      viewBox={spec.viewBox}
      fill="none"
      aria-hidden="true"
      className={`${spec.cls} ${colorClass} shrink-0 hidden lg:block transition-colors duration-150`}
    >
      <path
        d={spec.d}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d={spec.head}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface MosaicTileProps {
  frame: OccasionFrame
  aspectClass: string
  activeId: string | null
  onSelect: (id: string | null) => void
  desktopCalloutClass: string
  arrow: ArrowDirection
  accentArrow?: boolean
  captionLayout?: 'inline-after' | 'inline-before' | 'stacked-down' | 'stacked-up'
  tiltClass?: string
}

const MosaicTile: React.FC<MosaicTileProps> = ({
  frame,
  aspectClass,
  activeId,
  onSelect,
  desktopCalloutClass,
  arrow,
  accentArrow = false,
  captionLayout = 'inline-after',
  tiltClass = ''
}) => {
  const isActive = activeId === frame.id

  const flexDirection =
    captionLayout === 'inline-before'
      ? 'lg:flex-row-reverse'
      : captionLayout === 'stacked-down'
      ? 'lg:flex-col'
      : captionLayout === 'stacked-up'
      ? 'lg:flex-col-reverse'
      : 'lg:flex-row'

  return (
    <figure
      className="group relative flex flex-col"
      onMouseEnter={() => onSelect(frame.id)}
      onMouseLeave={() => onSelect(null)}
    >
      <div
        className={`relative overflow-hidden rounded-lg border bg-surface transition-colors duration-150 ease-out ${
          isActive ? 'border-accent/80' : 'border-border'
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

      {/* Single responsive annotation: clean caption on mobile, hand-drawn sketch callout in desktop perimeter */}
      <figcaption
        className={`mt-2 lg:mt-0 flex items-center gap-1.5 z-10 pointer-events-none ${flexDirection} ${desktopCalloutClass}`}
      >
        <span
          className={`inline-flex items-baseline gap-1.5 whitespace-nowrap ${tiltClass}`}
        >
          <span className="lg:hidden font-mono text-[11px] text-accent tabular-figures">
            {frame.index}
          </span>
          <span
            className={`text-xs sm:text-[13px] font-medium tracking-normal transition-colors duration-150 ${
              isActive ? 'text-text-primary' : 'text-text-secondary'
            }`}
          >
            {frame.label}
          </span>
        </span>
        <CalloutArrow direction={arrow} accent={accentArrow || isActive} />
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
      className="px-4 sm:px-6 py-20 border-b border-border bg-bg overflow-x-clip"
      aria-labelledby="occasions-heading"
    >
      <div className="max-w-6xl mx-auto">
        <div className="max-w-2xl mx-auto text-center mb-10 lg:mb-14">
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
            From wedding aisles and convocation steps to sunrise runs and campus fests, every event stays private with untouched original downloads.
          </p>
          <div className="mt-5 mx-auto w-12 h-0.5 rounded-full bg-accent/80" aria-hidden="true" />
        </div>

        {/* Outer perimeter gutter reserves clean margin on lg+ for floating hand-drawn annotations */}
        <div className="lg:px-32 lg:pt-14 lg:pb-16">
          <div className="relative">
            {/* Subtle darkroom registration crosshair on top-left corner */}
            <svg
              viewBox="0 0 18 18"
              fill="none"
              aria-hidden="true"
              className="hidden lg:block absolute -left-5 top-9 w-4 h-4 text-text-muted/70"
            >
              <path d="M9 1V17M1 9H17" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 lg:gap-3 items-start">
              {/* Left Column: Graduations, Office, Festivities */}
              <div className="lg:col-span-3 flex flex-col gap-4 lg:gap-3 lg:pt-12">
                <MosaicTile
                  frame={byId('graduations')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:-top-9 lg:left-0"
                  arrow="down-right"
                  captionLayout="inline-after"
                  tiltClass="lg:-rotate-2"
                />
                <MosaicTile
                  frame={byId('office')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:top-1/2 lg:-translate-y-1/2 lg:-left-32 lg:items-end"
                  arrow="right"
                  captionLayout="stacked-down"
                  tiltClass="lg:-rotate-1"
                />
                <MosaicTile
                  frame={byId('festivities')}
                  aspectClass="aspect-square"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:bottom-6 lg:-left-28 lg:items-end"
                  arrow="right"
                  accentArrow
                  captionLayout="stacked-down"
                  tiltClass="lg:rotate-1"
                />
              </div>

              {/* Center Cluster: Birthday centerpiece + Stage step + Travel & Family bottom */}
              <div className="lg:col-span-6 flex flex-col gap-4 lg:gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-3 items-end">
                  <MosaicTile
                    frame={byId('birthday')}
                    aspectClass="aspect-[3/4]"
                    activeId={activeId}
                    onSelect={setActiveId}
                    desktopCalloutClass="lg:absolute lg:-top-11 lg:left-3"
                    arrow="down-left"
                    accentArrow
                    captionLayout="inline-before"
                    tiltClass="lg:rotate-1"
                  />
                  <MosaicTile
                    frame={byId('stage')}
                    aspectClass="aspect-[4/3]"
                    activeId={activeId}
                    onSelect={setActiveId}
                    desktopCalloutClass="lg:absolute lg:-top-9 lg:right-2"
                    arrow="down"
                    captionLayout="inline-after"
                    tiltClass="lg:-rotate-1"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 lg:gap-3 items-start">
                  <div className="sm:col-span-7">
                    <MosaicTile
                      frame={byId('travel')}
                      aspectClass="aspect-[16/10]"
                      activeId={activeId}
                      onSelect={setActiveId}
                      desktopCalloutClass="lg:absolute lg:-bottom-10 lg:left-4"
                      arrow="up"
                      captionLayout="stacked-up"
                      tiltClass="lg:-rotate-1"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <MosaicTile
                      frame={byId('toasts')}
                      aspectClass="aspect-[4/5]"
                      activeId={activeId}
                      onSelect={setActiveId}
                      desktopCalloutClass="lg:absolute lg:-bottom-10 lg:right-1"
                      arrow="up-left"
                      accentArrow
                      captionLayout="stacked-up"
                      tiltClass="lg:rotate-1"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Dream weddings, Marathons, After-parties */}
              <div className="lg:col-span-3 flex flex-col gap-4 lg:gap-3 lg:pt-8">
                <MosaicTile
                  frame={byId('weddings')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:-top-9 lg:right-0"
                  arrow="down-left"
                  captionLayout="inline-before"
                  tiltClass="lg:rotate-1"
                />
                <MosaicTile
                  frame={byId('marathons')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:top-1/2 lg:-translate-y-1/2 lg:-right-32 lg:items-start"
                  arrow="left"
                  captionLayout="stacked-down"
                  tiltClass="lg:rotate-1"
                />
                <MosaicTile
                  frame={byId('dance')}
                  aspectClass="aspect-[4/3]"
                  activeId={activeId}
                  onSelect={setActiveId}
                  desktopCalloutClass="lg:absolute lg:-bottom-9 lg:right-0"
                  arrow="up-left"
                  accentArrow
                  captionLayout="stacked-up"
                  tiltClass="lg:-rotate-1"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
