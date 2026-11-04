/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Syne', 'sans-serif'],
        mono: ['JetBrains Mono', 'monospace'],
      },
      colors: {
        dark: {
          50:  '#e8eaf0',
          100: '#9196a4',
          200: '#5c6170',
          300: '#353840',
          400: '#2a2d36',
          500: '#1e2129',
          600: '#181b22',
          700: '#111318',
          800: '#0a0c10',
        },
        brand: {
          blue:   '#4f8ef7',
          blue2:  '#1a3a6e',
          blue3:  '#0d2050',
          green:  '#22c97a',
          green2: '#0f3d26',
          red:    '#f7564f',
          red2:   '#3d1510',
          amber:  '#f7b84f',
          amber2: '#3d2a10',
          purple: '#a47ef7',
        },
      },
    },
  },
  plugins: [],
}
