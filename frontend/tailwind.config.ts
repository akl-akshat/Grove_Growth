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
        // ── Core palette (from stitch code)
        primary:                    "#ccff00",
        "primary-dim":              "#beee00",
        background:                 "#080808",
        surface:                    "#080808",
        "surface-container":        "#121212",
        "surface-container-high":   "#1a1a1a",
        "surface-container-highest":"#222222",
        "surface-container-low":    "#0c0c0c",
        "surface-container-lowest": "#000000",
        "surface-dim":              "#080808",
        "surface-bright":           "#1a1a1a",
        "surface-variant":          "#121212",
        "on-surface":               "#f5f6f8",
        "on-surface-variant":       "#94a3b8",
        "on-background":            "#f5f6f8",
        "on-primary":               "#000000",
        outline:                    "#222222",
        "outline-variant":          "#333333",
        "error-dim":                "#d53d18",
        // ── Dashboard-specific (Bricolage variant uses slightly brighter neon)
        "card-dark":                "#161616",
        "background-dark":          "#0a0a0a",
      },
      fontFamily: {
        // Landing / Public pages: Plus Jakarta Sans + Inter + Space Grotesk
        headline: ["Plus Jakarta Sans", "sans-serif"],
        body:     ["Inter", "sans-serif"],
        label:    ["Space Grotesk", "sans-serif"],
        // Dashboard / App pages: Bricolage Grotesque display + Inter body
        accent:   ["Bricolage Grotesque", "sans-serif"],
        display:  ["Inter", "sans-serif"],
      },
      borderRadius: {
        DEFAULT: "0.5rem",
        sm:      "0.25rem",
        lg:      "1rem",
        xl:      "1.5rem",
        "2xl":   "1rem",
        "3xl":   "1.5rem",
        full:    "9999px",
      },
      boxShadow: {
        "neon-sm":  "0 0 10px rgba(204, 255, 0, 0.25)",
        "neon":     "0 0 20px rgba(204, 255, 0, 0.15)",
        "neon-lg":  "0 0 30px rgba(204, 255, 0, 0.20)",
        "neon-xl":  "0 0 40px rgba(204, 255, 0, 0.15)",
        "progress": "0 0 15px rgba(217, 255, 0, 0.5)",
      },
      transitionDuration: {
        "250": "250ms",
      },
      transitionProperty: {
        width: "width",
      },
    },
  },
  plugins: [],
};

export default config;
