/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#0C3B66',
          dark: '#082B4B',
          50: '#EEF4F9',
          100: '#DCE9F4',
          200: '#B9D3E9',
          600: '#15548A',
          700: '#0C3B66',
          800: '#082B4B',
        },
        accent: {
          DEFAULT: '#2F8F7F',
          dark: '#237A6B',
          50: '#EDF7F5',
          100: '#D4EEEA',
          200: '#A9DDD5',
          600: '#2F8F7F',
          700: '#237A6B',
        },
        canvas: '#F6F8FA',
        surface: '#FFFFFF',
        ink: { DEFAULT: '#0F172A', body: '#1E293B', muted: '#64748B' },
        line: '#E2E8F0',
        positive: { DEFAULT: '#1F7A63', strong: '#15803D', bg: '#EDF7F5', border: '#BDE2DA' },
        warn: { DEFAULT: '#B45309', accent: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
        crit: { DEFAULT: '#B91C1C', accent: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
      },
      fontFamily: {
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'],
        num: ['"IBM Plex Sans"', 'Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(15, 23, 42, 0.03)',
        pop: '0 10px 28px -8px rgba(15, 23, 42, 0.12), 0 2px 6px -2px rgba(15, 23, 42, 0.05)',
      },
      borderColor: { DEFAULT: '#E2E8F0' },
    },
  },
  plugins: [],
};
