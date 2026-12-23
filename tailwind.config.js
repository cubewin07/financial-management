/** @type {import('tailwindcss').Config} */

// Ledger & Brass palette. The app's markup still uses Tailwind's stock colour
// names (purple-*, cyan-*, slate-*...); these scales re-point those names at the
// app's own hues so a class like text-purple-300 renders brass, not violet.
const brass = {
  50: '#fbf6ea', 100: '#f5e9cc', 200: '#ecd59d', 300: '#e2bd6b', 400: '#d6a647', 500: '#c08e30',
  600: '#a07226', 700: '#7d5820', 800: '#5c411b', 900: '#3f2d15', 950: '#241a0b',
};
const sage = {
  50: '#eff8f3', 100: '#d6eee1', 200: '#b0dcc6', 300: '#86c6a7', 400: '#63af8b', 500: '#4a9574',
  600: '#3a785e', 700: '#2f5f4b', 800: '#264b3c', 900: '#1d3a2f', 950: '#0f211a',
};
const verdigris = {
  50: '#ecf7f6', 100: '#cfece9', 200: '#a3dad5', 300: '#73c2bb', 400: '#4fa8a1', 500: '#3a8d87',
  600: '#2e716d', 700: '#275a57', 800: '#214846', 900: '#1a3836', 950: '#0d201f',
};
const coral = {
  50: '#fdf1ed', 100: '#fadcd2', 200: '#f5bba9', 300: '#ef977c', 400: '#e5775a', 500: '#d65d40',
  600: '#b84a31', 700: '#933b29', 800: '#6f2f23', 900: '#4e231b', 950: '#2c120c',
};
// Warnings. Orange enough to stay apart from brass (brand) and yellow enough to stay apart from coral (over).
const ochre = {
  50: '#fdf4ea', 100: '#fae4cb', 200: '#f5cb9c', 300: '#efab66', 400: '#e2924a', 500: '#cb7831',
  600: '#a86027', 700: '#844b21', 800: '#61381b', 900: '#422716', 950: '#26160b',
};
const steel = {
  50: '#f1f4fa', 100: '#dde4f2', 200: '#bccbe6', 300: '#96acd5', 400: '#7a92c3', 500: '#6178ad',
  600: '#4e6190', 700: '#404f74', 800: '#343f5c', 900: '#282f44', 950: '#161a27',
};
const spruce = {
  50: '#f4f6f5', 100: '#e6ebe8', 200: '#cdd6d1', 300: '#aebab3', 400: '#8b9991', 500: '#6c7a72',
  600: '#55625b', 700: '#424d47', 800: '#2c3530', 900: '#1a201d', 950: '#0f1311',
};

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    // In rem, so someone who enlarges their browser's text gets the roomier small-screen layout.
    screens: { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' },
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        purple: brass,
        amber: ochre,
        indigo: steel,
        pink: coral,
        rose: coral,
        red: coral,
        cyan: verdigris,
        teal: sage,
        emerald: sage,
        sky: steel,
        slate: spruce,
      },
    },
  },
  plugins: [
    // A phone held sideways: wide enough for one row, too short to spend height on bars.
    ({ addVariant }) => addVariant('sideways', '@media (max-height: 28rem) and (min-width: 30rem)'),
  ],
};
