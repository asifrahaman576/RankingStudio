/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette (indigo/violet tone)
        brand: {
          50:  '#f5f7ff',
          100: '#ebefff',
          200: '#dde5ff',
          300: '#c5d2ff',
          350: '#b4c3ff',
          400: '#a3b7ff',
          500: '#7a94ff',
          600: '#536eff',
          650: '#4460f0',
          700: '#3c52e6',
          800: '#2b3ebc',
          850: '#1e2e9a',
          900: '#1d2a8c',
          950: '#131b5c',
          990: '#0a1138',
        },
        // Extended gray scale with fine-grained tokens
        gray: {
          50:  '#f9fafb',
          100: '#f3f4f6',
          150: '#eceef2',
          200: '#e5e7eb',
          300: '#d1d5db',
          350: '#b8bcc8',
          400: '#9ca3af',
          500: '#6b7280',
          550: '#5a6070',
          600: '#4b5563',
          650: '#404856',
          700: '#374151',
          750: '#2e3747',
          800: '#1f2937',
          // Fine dark shades used extensively in the UI
          850: '#181e2e',
          900: '#111827',
          905: '#0f1523',
          950: '#0b0f19',
          955: '#090d16',
          960: '#080c14',
          970: '#060a11',
          980: '#050810',
          990: '#03050d',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Avenir', 'Helvetica', 'Arial', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Consolas', 'monospace'],
      },
      animation: {
        'fade-in':       'fadeIn 0.2s ease-out',
        'slide-up':      'slideUp 0.3s ease-out',
        'pulse-slow':    'pulse 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn:  { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
  },
  plugins: [],
}
