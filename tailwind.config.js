/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        ink: '#1A1625',
        'ink-deep': '#0F0C15',
        ivory: '#F7F4EF',
        coral: '#FF6B6B',
        magenta: '#C44DFF',
        champagne: '#E8C77B',
      },
      fontFamily: {
        display: ['var(--font-display)'],
        sans: ['var(--font-ui)'],
      },
      boxShadow: {
        glass: '0 24px 80px -22px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.06)',
        glow: '0 0 42px -8px rgba(196,77,255,.6), 0 0 26px -12px rgba(255,107,107,.7)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(115deg, #FF6B6B 0%, #C44DFF 100%)',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translate3d(0,0,0) rotate(var(--r, 0deg))' },
          '50%': { transform: 'translate3d(0,-16px,0) rotate(calc(var(--r, 0deg) + 3deg))' },
        },
        shimmer: {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        breathe: {
          '0%, 100%': { transform: 'scale(1)', opacity: '.75' },
          '50%': { transform: 'scale(1.08)', opacity: '1' },
        },
      },
      animation: {
        float: 'float 9s ease-in-out infinite',
        shimmer: 'shimmer 2.2s linear infinite',
        breathe: 'breathe 2.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
