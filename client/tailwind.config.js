import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    path.resolve(__dirname, 'index.html'),
    path.resolve(__dirname, 'src/**/*.{js,ts,jsx,tsx}'),
  ],
  theme: {
    extend: {
      colors: {
        classic: {
          accent: '#10A37F',
          'accent-hover': '#0E8F6F',
          'light-bg': '#F8FAFC',
          'light-sidebar': '#F1F5F9',
          'light-input': '#FFFFFF',
          'light-surface': '#EEF2F6',
          'light-text': '#0F172A',
          'light-muted': '#64748B',
          'light-border': '#E2E8F0',
          'dark-bg': '#111419',
          'dark-sidebar': '#0B0E13',
          'dark-input': '#1B2028',
          'dark-surface': '#1D232D',
          'dark-text': '#F1F5F9',
          'dark-muted': '#94A3B8',
          'dark-border': '#262C36',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
