import type { Config } from 'tailwindcss';

// Theme « plateau d'echecs » : ebene, bois sombre, or mat, ivoire.
export default {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        base: {
          900: '#14110D',
          850: '#1B1712',
          800: '#221D16',
          700: '#2C251C'
        },
        steel: {
          100: '#EFE6D6', // ivoire
          300: '#D6CAB4',
          500: '#B9AD97', // sable
          700: '#8C806B'
        },
        accent: {
          400: '#C9A96A', // or mat
          500: '#D8BD85'
        },
        gold: '#B8975A',
        win: '#9DBF8A',
        loss: '#D08C7A'
      },
      fontFamily: {
        display: ['var(--font-display)', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif']
      },
      boxShadow: {
        card: '0 18px 50px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(216, 189, 133, 0.06)'
      },
      backgroundImage: {
        panel: 'linear-gradient(180deg, rgba(44, 37, 28, 0.92), rgba(27, 23, 18, 0.96))'
      }
    }
  },
  plugins: []
} satisfies Config;
