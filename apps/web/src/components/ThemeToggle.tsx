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
  const { theme, setTheme } = useThemeStore()
  const isDark = theme === 'dark'

  return (
    <div
      role="group"
      aria-label="Color theme"
      className={cn(
        'inline-flex items-center h-9 p-1 rounded-[10px] border border-border bg-surface-2 select-none',
        className
      )}
    >
      <button
        type="button"
        onClick={() => setTheme('dark')}
        aria-label="Night mode"
        aria-pressed={isDark}
        className={cn(
          'inline-flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-[7px] text-xs font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer whitespace-nowrap',
          isDark
            ? 'bg-surface text-text-primary shadow-sm'
            : 'text-text-muted hover:text-text-primary'
        )}
      >
        <Moon className={cn('w-3.5 h-3.5 shrink-0', isDark ? 'text-accent' : '')} strokeWidth={1.5} />
        {showLabel && <span className="hidden sm:inline">Night</span>}
      </button>

      <button
        type="button"
        onClick={() => setTheme('light')}
        aria-label="Day mode"
        aria-pressed={!isDark}
        className={cn(
          'inline-flex items-center gap-1.5 h-7 px-2 sm:px-2.5 rounded-[7px] text-xs font-medium transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer whitespace-nowrap',
          !isDark
            ? 'bg-surface text-text-primary shadow-sm'
            : 'text-text-muted hover:text-text-primary'
        )}
      >
        <Sun className={cn('w-3.5 h-3.5 shrink-0', !isDark ? 'text-accent' : '')} strokeWidth={1.5} />
        {showLabel && <span className="hidden sm:inline">Day</span>}
      </button>
    </div>
  )
}
