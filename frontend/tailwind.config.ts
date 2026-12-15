import type { Config } from "tailwindcss";

/** Precision Grid Telemetry palette — see globals.css for rationale. */
export default {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "ui-sans-system", "system-ui", "sans-serif"],
        serif: ["var(--font-serif)", "ui-serif", "Georgia", "serif"],
      },
      colors: {
        ink: "#070B14",
        card: "#0D1424",
        raised: "#131C31",
        power: {
          cyan: "#06B6D4",
          emerald: "#10B981",
          amber: "#F59E0B",
          crimson: "#EF4444",
        },
      },
    },
  },
  plugins: [],
} satisfies Config;
