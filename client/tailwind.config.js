/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: 'var(--lav-100)',
          100: 'var(--lav-100)',
          200: 'var(--lav-300)',
          300: 'var(--lav-300)',
          400: 'var(--lav-500)',
          500: 'var(--lav-500)',
          600: 'var(--lav-700)',
          700: 'var(--lav-700)',
          800: 'var(--lav-700)',
          900: 'var(--lav-700)',
        },
        surface: {
          50: 'var(--canvas)',
          100: 'var(--surface)',
          200: 'var(--surface-2)',
          300: 'var(--line)',
          400: 'var(--muted)',
          700: 'var(--line)',
          800: 'var(--surface-2)',
          850: 'var(--surface-2)',
          900: 'var(--surface)',
          950: 'var(--canvas)',
        },
        ink: {
          DEFAULT: 'var(--ink)',
          soft: 'var(--ink-soft)',
        },
        status: {
          success: 'var(--success)',
          warning: 'var(--warning)',
          danger: 'var(--danger)',
        },
      },
      fontFamily: {
        sans: ['"Onest"', '"Helvetica Neue"', 'Arial', 'sans-serif'],
        display: ['"Onest"', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      borderRadius: {
        xl: '12px',
        '2xl': '16px',
        '3xl': '16px',
        pill: '9999px',
      },
    },
  },
  plugins: [],
};
