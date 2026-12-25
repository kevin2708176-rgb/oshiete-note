/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '"Hiragino Maru Gothic ProN"',
          '"Rounded Mplus 1c"',
          '"BIZ UDPGothic"',
          '"Yu Gothic UI"',
          'sans-serif'
        ]
      }
    }
  },
  plugins: []
};
