/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        deep: '#12110F',
        bg: '#161513',
        surface: '#1C1A18',
        'surface-2': '#262421',
        accent: '#E5A032',
        'accent-hover': '#EDAE47',
        amber: {
          400: '#E5A032',
          500: '#D99226',
          600: '#BD7B1B'
        },
        success: '#4CC38A',
        warning: '#E5A032',
        danger: '#E5484D',
        'text-primary': '#EFE9DE',
        'text-secondary': '#B6AFA3',
        'text-muted': '#8A847A',
        border: '#2D2A26'
      },
      fontFamily: {
        sans: ['"Instrument Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.22, 1, 0.36, 1)'
      }
    }
  },
  plugins: []
}
