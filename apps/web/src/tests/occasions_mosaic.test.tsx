// @vitest-environment jsdom
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { OccasionsMosaic } from '../components/OccasionsMosaic'
import { OCCASION_FRAMES } from '../lib/occasions'

describe('OccasionsMosaic Landing Showcase', () => {
  it('references existing public image files for all 10 occasion frames', () => {
    const publicRoot = path.resolve(__dirname, '../../public')
    expect(OCCASION_FRAMES).toHaveLength(10)

    for (const frame of OCCASION_FRAMES) {
      const relativeAsset = frame.src.replace(/^\//, '')
      const assetPath = path.join(publicRoot, relativeAsset)
      expect(fs.existsSync(assetPath)).toBe(true)
    }
  })

  it('renders editorial heading and all occasion callouts without exclamation marks', () => {
    render(
      <MemoryRouter>
        <OccasionsMosaic />
      </MemoryRouter>
    )

    const heading = screen.getByRole('heading', {
      name: /Momento fits every kind of gathering/i
    })
    expect(heading).toBeTruthy()
    expect(heading.textContent).not.toContain('!')

    for (const frame of OCCASION_FRAMES) {
      expect(screen.getByText(frame.label)).toBeTruthy()
      expect(screen.getByAltText(frame.alt)).toBeTruthy()
    }
  })
})
