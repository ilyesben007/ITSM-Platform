/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#fff5f5",
          100: "#ffe4e4",
          200: "#ffc9c9",
          300: "#ff8f8f",
          400: "#ff5555",
          500: "#ff0000",
          600: "#e60000",
          700: "#cc0000",
          800: "#990000",
          900: "#660000",
        },
        secondary: {
          50: "#f0f9ff",
          100: "#e0f2fe",
          500: "#0ea5e9",
          700: "#0369a1",
        },
        dark: {
          900: "#0f172a",
          800: "#1e293b",
          700: "#334155",
        }
      },
      fontFamily: {
        sans: ["'Inter', 'Arial', sans-serif"],
        display: ["'Plus Jakarta Sans', sans-serif"],
      },
      boxShadow: {
        sm: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
        md: "0 4px 12px -2px rgba(0, 0, 0, 0.08)",
        lg: "0 10px 25px -3px rgba(0, 0, 0, 0.12)",
        xl: "0 20px 40px -5px rgba(0, 0, 0, 0.15)",
        "2xl": "0 25px 50px -12px rgba(0, 0, 0, 0.2)",
        glow: "0 0 20px rgba(255, 0, 0, 0.3)",
        "glow-lg": "0 0 40px rgba(255, 0, 0, 0.4)",
        "inner-glow": "inset 0 0 20px rgba(255, 0, 0, 0.1)",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic": "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
      },
      backdropBlur: {
        sm: "4px",
        md: "8px",
        lg: "12px",
      },
      borderRadius: {
        "3xl": "1.875rem",
      },
    },
  },
  plugins: [],
}
