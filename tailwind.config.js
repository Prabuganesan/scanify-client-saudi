/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: '#f0f3f9',
          100: '#dde4f0',
          200: '#bbcbe1',
          300: '#99b2d2',
          400: '#7799c3',
          500: '#557fb4',
          600: '#3c5f8b',
          700: '#2c4667',
          800: '#1c2d43',
          900: '#0B132B',
          950: '#050915',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
