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

  it('toggles between Night (dark) and Day (light) modes and persists preference', () => {
    render(<ThemeToggle />)

    const toggleBtn = screen.getByRole('button', { name: /Switch to Day mode/i })
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(toggleBtn.getAttribute('aria-pressed')).toBe('false')

    fireEvent.click(toggleBtn)

    expect(document.documentElement.dataset.theme).toBe('light')
    expect(window.localStorage.getItem('momento-theme')).toBe('light')
    const switchToNightBtn = screen.getByRole('button', { name: /Switch to Night mode/i })
    expect(switchToNightBtn.getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(switchToNightBtn)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(window.localStorage.getItem('momento-theme')).toBe('dark')
  })
})
