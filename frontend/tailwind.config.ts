import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#140D09",      // espresso ground
        panel: "#1D140E",
        panel2: "#261A12",
        line: "#2E2017",
        edge: "#3A2A1E",
        mute: "#8F7766",
        dust: "#B8A08C",
        sand: "#CDB8A6",
        cream: "#F3E6D8",
        copper: "#E39A5B",
        rope: "#5C4331",
      },
      fontFamily: {
        display: ["Anton", "Impact", "sans-serif"],
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      keyframes: {
        marquee: { from: { transform: "translateX(0)" }, to: { transform: "translateX(-50%)" } },
        pulseDot: { "0%,100%": { opacity: "0.35" }, "50%": { opacity: "1" } },
      },
      animation: {
        marquee: "marquee 24s linear infinite",
        pulseDot: "pulseDot 1.4s ease-in-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
