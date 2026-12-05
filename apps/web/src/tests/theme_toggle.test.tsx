// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { ThemeToggle } from '../components/ThemeToggle'
import { useThemeStore } from '../store/themeStore'

describe('Night and Day theme toggle', () => {
  beforeEach(() => {
    window.localStorage.clear()
    useThemeStore.getState().setTheme('dark')
  })

  it('switches cleanly between Night (dark) and Day (light) modes and persists preference', () => {
    render(<ThemeToggle />)

    const nightBtn = screen.getByRole('button', { name: /Night mode/i })
    const dayBtn = screen.getByRole('button', { name: /Day mode/i })

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(nightBtn.getAttribute('aria-pressed')).toBe('true')
    expect(dayBtn.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(dayBtn)

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(window.localStorage.getItem('momento-theme')).toBe('light')
    expect(nightBtn.getAttribute('aria-pressed')).toBe('false')
    expect(dayBtn.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(nightBtn)

    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem('momento-theme')).toBe('dark')
    expect(nightBtn.getAttribute('aria-pressed')).toBe('true')
  })
})
