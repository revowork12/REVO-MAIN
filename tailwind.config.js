/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#F1EAB1',
          50: '#fefcf5',
          100: '#fdf8e8',
          200: '#fbf1d1',
          300: '#f9eaba',
          400: '#f5e5a3',
          500: '#F1EAB1',
          600: '#edd08c',
          700: '#e8b667',
          800: '#e29c42',
          900: '#dc821d',
        },
        secondary: {
          DEFAULT: '#E34727',
          50: '#fef2f2',
          100: '#fde8e8',
          200: '#fbd5d5',
          300: '#f8b4b4',
          400: '#f87171',
          500: '#E34727',
          600: '#dc2626',
          700: '#b91c1c',
          800: '#991b1b',
          900: '#7f1d1d',
        },
        accent: {
          DEFAULT: '#000000',
          50: '#f7f7f7',
          100: '#e3e3e3',
          200: '#c8c8c8',
          300: '#a4a4a4',
          400: '#818181',
          500: '#666666',
          600: '#515151',
          700: '#434343',
          800: '#383838',
          900: '#000000',
        },
        // Keep old names for backward compatibility
        navy: {
          DEFAULT: '#214194',
          50: '#eff6ff',
          100: '#dbeafe',
          500: '#214194',
          600: '#1e3a8a',
          700: '#1d4ed8',
        },
        cream: {
          DEFAULT: '#c4c4c4',
          50: '#fafafa',
          100: '#f5f5f5',
          200: '#e5e5e5',
        },
      },
      fontFamily: {
        montserrat: ['Montserrat', 'sans-serif'],
        sans: ['Montserrat', 'sans-serif'],
      },
    },
  },
  plugins: [],
}