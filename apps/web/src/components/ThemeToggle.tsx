import React from 'react'
import { Moon, Sun } from 'lucide-react'
import { useThemeStore } from '../store/themeStore'
import { cn } from '../lib/utils'

interface ThemeToggleProps {
  className?: string
  showLabel?: boolean
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className,
  showLabel = true
}) => {
  const { theme, toggleTheme } = useThemeStore()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to Day mode' : 'Switch to Night mode'}
      aria-pressed={!isDark}
      title={isDark ? 'Switch to Day (light) mode' : 'Switch to Night (dark) mode'}
      className={cn(
        'inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-surface text-text-secondary hover:text-text-primary hover:bg-surface-2 transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer text-xs font-medium',
        className
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-accent" strokeWidth={1.5} />
      ) : (
        <Moon className="w-4 h-4 text-accent" strokeWidth={1.5} />
      )}
      {showLabel && (
        <span className="hidden sm:inline">{isDark ? 'Day' : 'Night'}</span>
      )}
    </button>
  )
}
