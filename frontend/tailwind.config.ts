import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        obsidian: "#101713",
        forest: "#142A20",
        emerald: { DEFAULT: "#20A879", dark: "#15803D" },
        mint: "#9ADCC0",
        champagne: "#D8BB83",
        ivory: "#F5F2E9",
        copper: "#B97850",
        stone: "#A6B1AA",
        risk: { low: "#16A34A", mid: "#D97706", high: "#DC2626" },
      },
      boxShadow: {
        glow: "0 0 40px -10px rgba(32,168,121,0.45)",
        card: "0 10px 40px -20px rgba(0,0,0,0.6)",
      },
    },
  },
  plugins: [],
} satisfies Config;
