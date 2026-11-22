/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#F3F6FB',
          100: '#E4EBF5',
          200: '#C6D4E8',
          300: '#9AB1D1',
          400: '#6A87B2',
          500: '#456491',
          600: '#2C4A73',
          700: '#1B3A5F',
          800: '#132C4A',
          900: '#0B1F3A',
          950: '#061225',
        },
        mustard: {
          50: '#FFFAEB',
          100: '#FEF1C7',
          200: '#FDE28A',
          300: '#FBCD4D',
          400: '#F7B733',
          500: '#E3A01B',
          600: '#C07C10',
          700: '#995B11',
          800: '#7C4815',
          900: '#683B16',
        },
        ink: {
          DEFAULT: '#0F172A',
          soft: '#33415C',
          muted: '#5B6B7F',
          faint: '#5F7085',
        },
        surface: {
          DEFAULT: '#FFFFFF',
          sunken: '#F4F6F9',
          muted: '#EDF1F6',
          border: '#DEE5EE',
        },
        success: {
          50: '#ECFDF3',
          100: '#D1FADF',
          600: '#067647',
          700: '#05603A',
        },
        warning: {
          50: '#FFFAEB',
          100: '#FEF0C7',
          600: '#B54708',
          700: '#93370D',
        },
        danger: {
          50: '#FEF3F2',
          100: '#FEE4E2',
          600: '#B42318',
          700: '#912018',
        },
      },
      fontFamily: {
        sans: [
          'Inter Variable',
          'Inter',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        display: ['Inter Variable', 'Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(11, 31, 58, 0.04), 0 8px 24px -12px rgba(11, 31, 58, 0.16)',
        lift: '0 2px 4px rgba(11, 31, 58, 0.06), 0 18px 36px -18px rgba(11, 31, 58, 0.28)',
        inset: 'inset 0 1px 0 rgba(255,255,255,0.08)',
      },
      maxWidth: {
        content: '1280px',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s ease-out both',
        'fade-in': 'fade-in 0.25s ease-out both',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
