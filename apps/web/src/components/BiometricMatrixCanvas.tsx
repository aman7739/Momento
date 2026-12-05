import React, { useEffect, useRef } from 'react'

interface BiometricMatrixCanvasProps {
  src: string
  isDark: boolean
  className?: string
}

const CHARS = ' .·:+▫▪'

/**
 * Renders an encrypted glyph-matrix abstraction of a locked frame on canvas
 * (8 fps, paused off-screen, single pass getImageData on load) so restricted
 * event photos stay visually obscured without exposing strangers' faces.
 */
export const BiometricMatrixCanvas: React.FC<BiometricMatrixCanvasProps> = ({
  src,
  isDark,
  className = ''
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let cancelled = false
    let rafId = 0
    let observer: IntersectionObserver | null = null
    let visible = true

    const width = 240
    const height = 135
    const cell = 7
    const columns = Math.floor(width / cell)
    const rows = Math.floor(height / cell)

    canvas.width = width
    canvas.height = height

    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.src = src

    img.onload = () => {
      if (cancelled) return

      const sample = document.createElement('canvas')
      sample.width = columns
      sample.height = rows
      const sampler = sample.getContext('2d', { willReadFrequently: true })
      if (!sampler) return

      sampler.drawImage(img, 0, 0, columns, rows)
      let pixels: Uint8ClampedArray
      try {
        pixels = sampler.getImageData(0, 0, columns, rows).data
      } catch {
        return
      }

      const atlas = document.createElement('canvas')
      atlas.width = cell * CHARS.length
      atlas.height = cell
      const pen = atlas.getContext('2d')
      if (!pen) return

      pen.font = `500 ${cell + 1}px "JetBrains Mono", monospace`
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillStyle = isDark ? '#8A847A' : '#7B7266'
      ;[...CHARS].forEach((ch, idx) => {
        pen.fillText(ch, idx * cell + cell / 2, cell / 2)
      })

      const accentAtlas = document.createElement('canvas')
      accentAtlas.width = cell * CHARS.length
      accentAtlas.height = cell
      const accentPen = accentAtlas.getContext('2d')
      if (accentPen) {
        accentPen.font = `500 ${cell + 1}px "JetBrains Mono", monospace`
        accentPen.textAlign = 'center'
        accentPen.textBaseline = 'middle'
        accentPen.fillStyle = isDark ? '#E5A032' : '#B46909'
        ;[...CHARS].forEach((ch, idx) => {
          accentPen.fillText(ch, idx * cell + cell / 2, cell / 2)
        })
      }

      const cells: Array<{ x: number; y: number; light: number; seed: number }> = []
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) {
          const i = (y * columns + x) * 4
          const r = pixels[i] ?? 0
          const g = pixels[i + 1] ?? 0
          const b = pixels[i + 2] ?? 0
          const light = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
          cells.push({
            x,
            y,
            light,
            seed: Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
          })
        }
      }

      const draw = (step: number) => {
        ctx.clearRect(0, 0, width, height)
        for (const c of cells) {
          if (c.light < 0.08) continue
          const pulse = Math.sin(c.seed + step * 0.45)
          const jitter = pulse > 0.93 ? 1 : 0
          const pick = Math.min(CHARS.length - 1, Math.floor(c.light * CHARS.length) + jitter)
          const useAccent = accentAtlas && pulse > 0.96
          ctx.drawImage(
            useAccent ? accentAtlas : atlas,
            pick * cell,
            0,
            cell,
            cell,
            c.x * cell,
            c.y * cell,
            cell,
            cell
          )
        }
      }

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches

      draw(0)
      if (prefersReduced) return

      if (typeof IntersectionObserver !== 'undefined') {
        observer = new IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting)
        })
        observer.observe(canvas)
      }

      let last = 0
      let step = 1
      const loop = (now: number) => {
        if (cancelled) return
        rafId = requestAnimationFrame(loop)
        if (!visible || now - last < 125) return
        last = now
        draw(step++)
      }
      rafId = requestAnimationFrame(loop)
    }

    return () => {
      cancelled = true
      if (rafId) cancelAnimationFrame(rafId)
      if (observer) observer.disconnect()
    }
  }, [src, isDark])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`w-full h-full block opacity-75 ${className}`}
    />
  )
}
