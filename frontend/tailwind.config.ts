import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Neon Blueprint Design System
        primary: "#ccff00",
        "primary-dim": "#beee00",
        background: "#080808",
        "surface-container": "#121212",
        "surface-container-high": "#1a1a1a",
        "surface-container-highest": "#222222",
        outline: "#222222",
        "outline-variant": "#333333",
        "on-surface": "#f5f6f8",
        "on-surface-variant": "#94a3b8",
        "error-dim": "#d53d18",
        error: "#ffb4ab",
      },
      fontFamily: {
        headline: ["var(--font-plus-jakarta)", "sans-serif"],
        body: ["var(--font-inter)", "sans-serif"],
        label: ["var(--font-space-grotesk)", "sans-serif"],
        accent: ["var(--font-bricolage)", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "0.25rem",
        lg: "0.5rem",
        xl: "0.75rem",
        "2xl": "1rem",
        "3xl": "1.5rem",
        full: "9999px",
      },
      boxShadow: {
        neon: "0 0 20px rgba(204, 255, 0, 0.15)",
        "neon-strong": "0 0 30px rgba(204, 255, 0, 0.25)",
        "neon-bar": "0 0 15px rgba(204, 255, 0, 0.5)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
      },
    },
  },
  plugins: [],
};

export default config;
