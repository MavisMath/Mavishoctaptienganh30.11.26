/** @type {import('tailwindcss').Config} */
export default defineConfig();

function defineConfig() {
  return {
    darkMode: 'class',
    content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
    theme: {
      extend: {
        colors: {
          cream: {
            DEFAULT: '#FFFDF5',
            50: '#FFFDF5',
            100: '#FFF8E3',
            200: '#FDEEC5',
            300: '#F7DFA1',
          },
          blush: {
            DEFAULT: '#FADADD',
            50: '#FFF5F6',
            100: '#FCE8EA',
            200: '#FADADD',
            300: '#F4B8BF',
            400: '#E98B96',
          },
          cocoa: {
            DEFAULT: '#5C4033',
            50: '#F6EFEA',
            100: '#E8DBD2',
            200: '#CEB6A7',
            400: '#9B7B6B',
            500: '#7D5D4E',
            600: '#5C4033',
            700: '#473025',
          },
          sage: {
            DEFAULT: '#A8E6CF',
            50: '#EEFAF5',
            100: '#D4F5E6',
            200: '#A8E6CF',
            400: '#5CC49E',
            600: '#2E7D5E',
          },
          coral: {
            DEFAULT: '#FF8B94',
            50: '#FFF0F1',
            100: '#FFD9DC',
            200: '#FF8B94',
            400: '#EB5E6A',
            600: '#B93440',
          },
          butter: {
            DEFAULT: '#FFE28A',
            100: '#FFF3CC',
            300: '#FFD45E',
            500: '#E0A316',
          },
        },
        fontFamily: {
          sans: ['"Nunito"', '"Quicksand"', 'ui-rounded', 'system-ui', 'sans-serif'],
          display: ['"Quicksand"', '"Nunito"', 'ui-rounded', 'system-ui', 'sans-serif'],
        },
        boxShadow: {
          tactile: '0 4px 0 0 #E5D4C0',
          'tactile-pink': '0 4px 0 0 #E8B4BA',
          'tactile-sage': '0 4px 0 0 #6CC4A3',
          'tactile-coral': '0 4px 0 0 #E0636E',
          'tactile-cocoa': '0 4px 0 0 #3E2A20',
          'tactile-butter': '0 4px 0 0 #D9A526',
          soft: '0 8px 28px -6px rgba(92, 64, 51, 0.10)',
          float: '0 14px 36px -8px rgba(92, 64, 51, 0.18)',
        },
        keyframes: {
          floatSlow: {
            '0%, 100%': { transform: 'translate3d(0, 0, 0)' },
            '50%': { transform: 'translate3d(0, -6px, 0)' },
          },
          wiggle: {
            '0%, 100%': { transform: 'translate3d(0, 0, 0) rotate(-3deg)' },
            '50%': { transform: 'translate3d(0, 0, 0) rotate(3deg)' },
          },
          popIn: {
            '0%': { opacity: '0', transform: 'translate3d(0, 6px, 0) scale(0.94)' },
            '100%': { opacity: '1', transform: 'translate3d(0, 0, 0) scale(1)' },
          },
          shimmer: {
            '0%': { transform: 'translate3d(-100%, 0, 0)' },
            '100%': { transform: 'translate3d(100%, 0, 0)' },
          },
        },
        animation: {
          'float-slow': 'floatSlow 3.4s ease-in-out infinite',
          wiggle: 'wiggle 1.8s ease-in-out infinite',
          'pop-in': 'popIn 0.22s ease-out forwards',
          shimmer: 'shimmer 2.2s linear infinite',
        },
      },
    },
    plugins: [],
  };
}
