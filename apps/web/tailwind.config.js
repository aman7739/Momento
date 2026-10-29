/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0C0D12',
        surface: '#151720',
        'surface-2': '#1D202D',
        accent: '#6366F1',
        'accent-hover': '#4F46E5',
        amber: {
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706'
        },
        success: '#10B981',
        warning: '#F59E0B',
        danger: '#EF4444',
        'text-primary': '#F8FAFC',
        'text-muted': '#94A3B8',
        border: '#26293A'
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace']
      }
    }
  },
  plugins: []
}
