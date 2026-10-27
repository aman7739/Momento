/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0F0F13',
        surface: '#1A1A24',
        'surface-2': '#22222F',
        accent: '#6C63FF',
        'accent-hover': '#5A52E0',
        success: '#22C55E',
        warning: '#F59E0B',
        danger: '#EF4444',
        'text-primary': '#F1F1F5',
        'text-muted': '#8888A0',
        border: '#2E2E42'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      }
    }
  },
  plugins: []
}
